import {
  authSessionResponseSchema,
  authTokensResponseSchema,
  authUserSchema,
  loginRequestSchema,
  logoutRequestSchema,
  refreshTokenRequestSchema,
  registerRequestSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthService } from '../../application/auth/auth.service.js';
import { getRequiredAuthUser, requireAuth } from '../plugins/auth-guard.js';

export interface AuthRoutesOptions {
  authService: AuthService;
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: AuthRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { authService } = options;

  typedApp.post(
    '/api/v1/auth/register',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Register a new musician/organizer account',
        body: registerRequestSchema,
        response: {
          201: authSessionResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const session = await authService.register(request.body);
      return reply.status(201).send(session);
    },
  );

  typedApp.post(
    '/api/v1/auth/login',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Login with email and password',
        body: loginRequestSchema,
        response: {
          200: authSessionResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const session = await authService.login(request.body);
      return reply.status(200).send(session);
    },
  );

  typedApp.post(
    '/api/v1/auth/refresh',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and obtain a new access token',
        body: refreshTokenRequestSchema,
        response: {
          200: authTokensResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tokens = await authService.refresh(request.body.refreshToken);
      return reply.status(200).send(tokens);
    },
  );

  typedApp.post(
    '/api/v1/auth/logout',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Auth'],
        summary: 'Revoke refresh token on logout',
        security: [{ bearerAuth: [] }],
        body: logoutRequestSchema,
        response: {
          204: z.void().describe('Sesión cerrada'),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      await authService.logout(authUser.userId, request.body.refreshToken);
      return reply.status(204).send();
    },
  );

  typedApp.get(
    '/api/v1/auth/me',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Auth'],
        summary: 'Get authenticated account summary',
        security: [{ bearerAuth: [] }],
        response: {
          200: authUserSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const user = await authService.getMe(authUser.userId);
      return reply.status(200).send(user);
    },
  );
}
