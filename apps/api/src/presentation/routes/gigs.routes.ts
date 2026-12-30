import {
  createGigRequestSchema,
  createPaginatedResponseSchema,
  gigDetailSchema,
  gigSummarySchema,
  listGigsQuerySchema,
  listMyGigsQuerySchema,
  myGigSummarySchema,
  updateGigSchema,
  updateGigStatusRequestSchema,
  uuidSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { GigsService } from '../../application/gigs/gigs.service.js';
import { getRequiredAuthUser, optionalAuth, requireAuth } from '../plugins/auth-guard.js';

export interface GigsRoutesOptions {
  gigsService: GigsService;
}

export async function registerGigsRoutes(
  app: FastifyInstance,
  options: GigsRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { gigsService } = options;

  typedApp.get(
    '/api/v1/gigs',
    {
      preHandler: optionalAuth,
      schema: {
        tags: ['Gigs'],
        summary: 'List open gigs ("huesos") with filters and pagination',
        querystring: listGigsQuerySchema,
        response: {
          200: createPaginatedResponseSchema(gigSummarySchema),
        },
      },
    },
    async (request, reply) => {
      const result = await gigsService.listOpenGigs(request.query, request.authUser?.userId);
      return reply.status(200).send(result);
    },
  );

  typedApp.get(
    '/api/v1/gigs/mine',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Gigs'],
        summary: 'List gigs published by the authenticated organizer',
        security: [{ bearerAuth: [] }],
        querystring: listMyGigsQuerySchema,
        response: {
          200: createPaginatedResponseSchema(myGigSummarySchema),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const result = await gigsService.listMyGigs(authUser.userId, request.query);
      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    '/api/v1/gigs',
    {
      config: {
        rateLimit: { max: 15, timeWindow: '1 minute' },
      },
      preHandler: requireAuth,
      schema: {
        tags: ['Gigs'],
        summary: 'Publish a new gig or urgent substitute request',
        security: [{ bearerAuth: [] }],
        body: createGigRequestSchema,
        response: {
          201: gigDetailSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const created = await gigsService.createGig(authUser.userId, request.body);
      return reply.status(201).send(created);
    },
  );

  typedApp.get(
    '/api/v1/gigs/:gigId',
    {
      preHandler: optionalAuth,
      schema: {
        tags: ['Gigs'],
        summary: 'Get gig detail',
        params: z.object({ gigId: uuidSchema }),
        response: {
          200: gigDetailSchema,
        },
      },
    },
    async (request, reply) => {
      const gig = await gigsService.getGigDetail(request.params.gigId, request.authUser?.userId);
      return reply.status(200).send(gig);
    },
  );

  typedApp.patch(
    '/api/v1/gigs/:gigId',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Gigs'],
        summary: 'Edit an open gig ("hueso")',
        security: [{ bearerAuth: [] }],
        params: z.object({ gigId: uuidSchema }),
        body: updateGigSchema,
        response: {
          200: gigDetailSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const updated = await gigsService.updateGig({
        gigId: request.params.gigId,
        organizerUserId: authUser.userId,
        input: request.body,
      });
      return reply.status(200).send(updated);
    },
  );

  typedApp.patch(
    '/api/v1/gigs/:gigId/status',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Gigs'],
        summary: 'Update gig status (OPEN, FILLED, CANCELLED)',
        security: [{ bearerAuth: [] }],
        params: z.object({ gigId: uuidSchema }),
        body: updateGigStatusRequestSchema,
        response: {
          200: gigDetailSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const updated = await gigsService.updateGigStatus({
        gigId: request.params.gigId,
        organizerUserId: authUser.userId,
        status: request.body.status,
      });
      return reply.status(200).send(updated);
    },
  );
}
