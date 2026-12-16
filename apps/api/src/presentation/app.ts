import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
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
  GigsService,
  ProfilesService,
} from '../application/index.js';
import type { AppEnv } from '../infrastructure/config/env.js';
import type { AppDatabase } from '../infrastructure/database/client.js';
import { PostgresApplicationsRepository } from '../infrastructure/database/repositories/postgres-applications.repository.js';
import { PostgresAuthRepository } from '../infrastructure/database/repositories/postgres-auth.repository.js';
import { PostgresCatalogsRepository } from '../infrastructure/database/repositories/postgres-catalogs.repository.js';
import { PostgresGigsRepository } from '../infrastructure/database/repositories/postgres-gigs.repository.js';
import { PostgresProfilesRepository } from '../infrastructure/database/repositories/postgres-profiles.repository.js';
import { Argon2PasswordHasher } from '../infrastructure/security/argon2-password-hasher.js';
import { JwtTokenService } from '../infrastructure/security/jwt-token-service.js';
import { registerErrorHandlers } from './error-handler.js';
import { registerAuthPlugin } from './plugins/auth-guard.js';
import { registerApplicationsRoutes } from './routes/applications.routes.js';
import { registerAuthRoutes } from './routes/auth.routes.js';
import { registerCatalogsRoutes } from './routes/catalogs.routes.js';
import { registerGigsRoutes } from './routes/gigs.routes.js';
import { registerHealthRoutes } from './routes/health.routes.js';
import { registerProfilesRoutes } from './routes/profiles.routes.js';

export interface BuildAppOptions {
  env: AppEnv;
  db?: AppDatabase;
  checkDbHealth: () => Promise<boolean>;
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

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  const allowedOrigins = options.env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins.length === 0 || allowedOrigins.includes('*') ? true : allowedOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  await registerAuthPlugin(app, {
    secret: options.env.JWT_ACCESS_SECRET,
    expiresIn: options.env.JWT_ACCESS_EXPIRES_IN,
  });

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

    const authService = new AuthService(
      new PostgresAuthRepository(options.db),
      passwordHasher,
      tokenService,
      options.env.REFRESH_TOKEN_TTL_DAYS,
    );
    const catalogsService = new CatalogsService(new PostgresCatalogsRepository(options.db));
    const profilesService = new ProfilesService(new PostgresProfilesRepository(options.db));
    const gigsService = new GigsService(new PostgresGigsRepository(options.db));
    const applicationsService = new ApplicationsService(
      new PostgresApplicationsRepository(options.db),
    );

    await app.register(registerAuthRoutes, { authService });
    await app.register(registerCatalogsRoutes, { catalogsService });
    await app.register(registerProfilesRoutes, { profilesService });
    await app.register(registerGigsRoutes, { gigsService });
    await app.register(registerApplicationsRoutes, { applicationsService });
  }

  return app;
}
