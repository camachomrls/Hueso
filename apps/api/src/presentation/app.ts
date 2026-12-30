import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { ERROR_CODES } from '@hueso/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import {
  ApplicationsService,
  AuthService,
  CatalogsService,
  DirectRequestsService,
  GigsService,
  ProfilesService,
  ReviewsService,
} from '../application/index.js';
import type { EmailSender } from '../domain/ports/email-sender.port.js';
import { MAX_BANNER_BYTES, type MediaStoragePort } from '../domain/ports/media-storage.port.js';
import type { AppEnv } from '../infrastructure/config/env.js';
import type { AppDatabase } from '../infrastructure/database/client.js';
import { PostgresApplicationsRepository } from '../infrastructure/database/repositories/postgres-applications.repository.js';
import { PostgresAuthRepository } from '../infrastructure/database/repositories/postgres-auth.repository.js';
import { PostgresCatalogsRepository } from '../infrastructure/database/repositories/postgres-catalogs.repository.js';
import { PostgresDirectRequestsRepository } from '../infrastructure/database/repositories/postgres-direct-requests.repository.js';
import { PostgresGigsRepository } from '../infrastructure/database/repositories/postgres-gigs.repository.js';
import { PostgresProfilesRepository } from '../infrastructure/database/repositories/postgres-profiles.repository.js';
import { PostgresReviewsRepository } from '../infrastructure/database/repositories/postgres-reviews.repository.js';
import { ConsoleEmailSender } from '../infrastructure/email/console-email-sender.js';
import { ResendEmailSender } from '../infrastructure/email/resend-email-sender.js';
import { CloudinaryMediaStorage } from '../infrastructure/media/cloudinary-media-storage.js';
import { LocalDevMediaStorage } from '../infrastructure/media/local-dev-media-storage.js';
import { Argon2PasswordHasher } from '../infrastructure/security/argon2-password-hasher.js';
import { JwtTokenService } from '../infrastructure/security/jwt-token-service.js';
import { registerErrorHandlers } from './error-handler.js';
import { registerAuthPlugin } from './plugins/auth-guard.js';
import { registerApplicationsRoutes } from './routes/applications.routes.js';
import { registerAuthRoutes } from './routes/auth.routes.js';
import { registerCatalogsRoutes } from './routes/catalogs.routes.js';
import { registerDirectRequestsRoutes } from './routes/direct-requests.routes.js';
import { registerGigsRoutes } from './routes/gigs.routes.js';
import { registerHealthRoutes } from './routes/health.routes.js';
import { registerMusiciansRoutes } from './routes/musicians.routes.js';
import { registerProfilesRoutes } from './routes/profiles.routes.js';
import { registerReviewsRoutes } from './routes/reviews.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiRoot = path.resolve(__dirname, '../..');

export interface BuildAppOptions {
  env: AppEnv;
  db?: AppDatabase;
  checkDbHealth: () => Promise<boolean>;
  emailSender?: EmailSender;
  mediaStorage?: MediaStoragePort;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: true,
    logger:
      options.env.NODE_ENV === 'test'
        ? false
        : {
            level: options.env.LOG_LEVEL,
          },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const isProd = options.env.NODE_ENV === 'production';

  await app.register(helmet, {
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'none'"],
            frameAncestors: ["'none'"],
          },
        }
      : false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(multipart, {
    limits: {
      fileSize: MAX_BANNER_BYTES,
      files: 1,
    },
  });

  const allowedOrigins = options.env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins.length === 0 || allowedOrigins.includes('*') ? true : allowedOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  if (options.env.NODE_ENV !== 'test') {
    await app.register(rateLimit, {
      global: true,
      max: 120,
      timeWindow: '1 minute',
      errorResponseBuilder: () => ({
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Demasiadas solicitudes. Intenta de nuevo en un momento.',
        },
      }),
    });
  }

  await registerAuthPlugin(app, {
    secret: options.env.JWT_ACCESS_SECRET,
    expiresIn: options.env.JWT_ACCESS_EXPIRES_IN,
  });

  if (!isProd) {
    await app.register(swagger, {
      openapi: {
        openapi: '3.1.0',
        info: {
          title: 'Hueso API',
          description:
            'API REST para conectar músicos en México: suplencias urgentes ("huesos"), toquines y disponibilidad.',
          version: '0.1.0',
        },
        components: {
          securitySchemes: {
            bearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
            },
          },
        },
      },
      transform: jsonSchemaTransform,
    });

    await app.register(swaggerUi, {
      routePrefix: '/docs',
    });
  }

  app.setNotFoundHandler((_request, reply) => {
    void reply.status(404).send({
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: 'La ruta solicitada no existe.',
      },
    });
  });

  app.setErrorHandler(registerErrorHandlers);

  await app.register(registerHealthRoutes, {
    checkDbHealth: options.checkDbHealth,
  });

  if (options.db) {
    const passwordHasher = new Argon2PasswordHasher();
    const tokenService = new JwtTokenService((payload) => app.jwt.sign(payload));

    const emailSender =
      options.emailSender ??
      (options.env.RESEND_API_KEY
        ? new ResendEmailSender({
            apiKey: options.env.RESEND_API_KEY,
            from: options.env.EMAIL_FROM,
            logger: app.log,
          })
        : new ConsoleEmailSender({ logger: app.log }));

    const authService = new AuthService(
      new PostgresAuthRepository(options.db),
      passwordHasher,
      tokenService,
      options.env.REFRESH_TOKEN_TTL_DAYS,
      emailSender,
      options.env.WEB_APP_URL,
    );
    const hasCloudinary = Boolean(
      options.env.CLOUDINARY_CLOUD_NAME &&
      options.env.CLOUDINARY_API_KEY &&
      options.env.CLOUDINARY_API_SECRET,
    );
    const uploadsRootDir = path.resolve(apiRoot, 'uploads');

    if (!options.mediaStorage && !hasCloudinary && options.env.NODE_ENV !== 'test') {
      mkdirSync(path.join(uploadsRootDir, 'avatars'), { recursive: true });
      mkdirSync(path.join(uploadsRootDir, 'banners'), { recursive: true });
      await app.register(fastifyStatic, {
        root: uploadsRootDir,
        prefix: '/uploads/',
        decorateReply: false,
      });
    }

    const mediaStorage: MediaStoragePort =
      options.mediaStorage ??
      (hasCloudinary
        ? new CloudinaryMediaStorage({
            cloudName: options.env.CLOUDINARY_CLOUD_NAME!,
            apiKey: options.env.CLOUDINARY_API_KEY!,
            apiSecret: options.env.CLOUDINARY_API_SECRET!,
            logger: app.log,
          })
        : new LocalDevMediaStorage({
            uploadsRootDir,
            defaultBaseUrl: `http://localhost:${options.env.PORT}`,
            memoryOnly: options.env.NODE_ENV === 'test',
          }));

    const catalogsService = new CatalogsService(new PostgresCatalogsRepository(options.db));
    const profilesService = new ProfilesService(
      new PostgresProfilesRepository(options.db),
      mediaStorage,
    );
    const gigsService = new GigsService(new PostgresGigsRepository(options.db));
    const applicationsService = new ApplicationsService(
      new PostgresApplicationsRepository(options.db),
    );
    const directRequestsService = new DirectRequestsService(
      new PostgresDirectRequestsRepository(options.db),
    );
    const reviewsService = new ReviewsService(new PostgresReviewsRepository(options.db));

    await app.register(registerAuthRoutes, { authService });
    await app.register(registerCatalogsRoutes, { catalogsService });
    await app.register(registerProfilesRoutes, { profilesService, defaultPort: options.env.PORT });
    await app.register(registerMusiciansRoutes, { profilesService });
    await app.register(registerGigsRoutes, { gigsService });
    await app.register(registerApplicationsRoutes, { applicationsService });
    await app.register(registerDirectRequestsRoutes, { directRequestsService });
    await app.register(registerReviewsRoutes, { reviewsService });
  }

  return app;
}
