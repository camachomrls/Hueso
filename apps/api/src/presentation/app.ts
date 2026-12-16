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
import type { AppEnv } from '../infrastructure/config/env.js';
import { registerErrorHandlers } from './error-handler.js';
import { registerHealthRoutes } from './routes/health.routes.js';

export interface BuildAppOptions {
  env: AppEnv;
  checkDbHealth: () => Promise<boolean>;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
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
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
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

  return app;
}
