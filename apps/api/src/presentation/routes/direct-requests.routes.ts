import {
  createDirectRequestSchema,
  createPaginatedResponseSchema,
  directRequestSchema,
  listDirectRequestsQuerySchema,
  respondDirectRequestSchema,
  uuidSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { DirectRequestsService } from '../../application/direct-requests/direct-requests.service.js';
import { getRequiredAuthUser, requireAuth } from '../plugins/auth-guard.js';

export interface DirectRequestsRoutesOptions {
  directRequestsService: DirectRequestsService;
}

export async function registerDirectRequestsRoutes(
  app: FastifyInstance,
  options: DirectRequestsRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { directRequestsService } = options;

  typedApp.post(
    '/api/v1/direct-requests',
    {
      config: {
        rateLimit: { max: 15, timeWindow: '1 minute' },
      },
      preHandler: requireAuth,
      schema: {
        tags: ['Direct Requests'],
        summary: 'Send a direct 1-on-1 booking request to a musician',
        security: [{ bearerAuth: [] }],
        body: createDirectRequestSchema,
        response: {
          201: directRequestSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const created = await directRequestsService.createDirectRequest({
        requesterId: authUser.userId,
        input: request.body,
      });
      return reply.status(201).send(created);
    },
  );

  typedApp.get(
    '/api/v1/direct-requests/received',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Direct Requests'],
        summary: 'List direct 1-on-1 requests received by the authenticated musician',
        security: [{ bearerAuth: [] }],
        querystring: listDirectRequestsQuerySchema,
        response: {
          200: createPaginatedResponseSchema(directRequestSchema),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const result = await directRequestsService.listReceivedDirectRequests({
        musicianId: authUser.userId,
        query: request.query,
      });
      return reply.status(200).send(result);
    },
  );

  typedApp.get(
    '/api/v1/direct-requests/sent',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Direct Requests'],
        summary: 'List direct 1-on-1 requests sent by the authenticated user',
        security: [{ bearerAuth: [] }],
        querystring: listDirectRequestsQuerySchema,
        response: {
          200: createPaginatedResponseSchema(directRequestSchema),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const result = await directRequestsService.listSentDirectRequests({
        requesterId: authUser.userId,
        query: request.query,
      });
      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    '/api/v1/direct-requests/:requestId/accept',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Direct Requests'],
        summary: 'Accept a pending direct request (target musician only)',
        security: [{ bearerAuth: [] }],
        params: z.object({ requestId: uuidSchema }),
        body: respondDirectRequestSchema.nullish(),
        response: {
          200: directRequestSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const accepted = await directRequestsService.acceptDirectRequest({
        requestId: request.params.requestId,
        musicianId: authUser.userId,
        responseNote: request.body?.responseNote,
      });
      return reply.status(200).send(accepted);
    },
  );

  typedApp.post(
    '/api/v1/direct-requests/:requestId/reject',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Direct Requests'],
        summary: 'Reject a pending direct request (target musician only)',
        security: [{ bearerAuth: [] }],
        params: z.object({ requestId: uuidSchema }),
        body: respondDirectRequestSchema.nullish(),
        response: {
          200: directRequestSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const rejected = await directRequestsService.rejectDirectRequest({
        requestId: request.params.requestId,
        musicianId: authUser.userId,
        responseNote: request.body?.responseNote,
      });
      return reply.status(200).send(rejected);
    },
  );

  typedApp.post(
    '/api/v1/direct-requests/:requestId/cancel',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Direct Requests'],
        summary: 'Cancel a pending or accepted direct request (requester only)',
        security: [{ bearerAuth: [] }],
        params: z.object({ requestId: uuidSchema }),
        response: {
          200: directRequestSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const cancelled = await directRequestsService.cancelDirectRequest({
        requestId: request.params.requestId,
        requesterId: authUser.userId,
      });
      return reply.status(200).send(cancelled);
    },
  );
}
