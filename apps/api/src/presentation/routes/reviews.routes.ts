import {
  createReviewRequestSchema,
  createReviewResponseSchema,
  listMusicianReviewsQuerySchema,
  musicianReviewsResponseSchema,
  myReviewsResponseSchema,
  pendingReviewsResponseSchema,
  uuidSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { ReviewsService } from '../../application/reviews/reviews.service.js';
import { getRequiredAuthUser, requireAuth } from '../plugins/auth-guard.js';

export interface ReviewsRoutesOptions {
  reviewsService: ReviewsService;
}

export async function registerReviewsRoutes(
  app: FastifyInstance,
  options: ReviewsRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { reviewsService } = options;

  typedApp.post(
    '/api/v1/reviews',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Reviews'],
        summary: 'Submit a verified review after a completed gig or direct request',
        security: [{ bearerAuth: [] }],
        body: createReviewRequestSchema,
        response: {
          201: createReviewResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const result = await reviewsService.createReview({
        reviewerId: authUser.userId,
        input: request.body,
      });
      return reply.status(201).send(result);
    },
  );

  typedApp.get(
    '/api/v1/reviews/pending',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Reviews'],
        summary: 'List completed confirmed engagements pending review by the authenticated user',
        security: [{ bearerAuth: [] }],
        response: {
          200: pendingReviewsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const data = await reviewsService.listPendingReviews(authUser.userId);
      return reply.status(200).send({ data });
    },
  );

  typedApp.get(
    '/api/v1/reviews/mine',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Reviews'],
        summary: 'Get reviews received and given by the authenticated user',
        security: [{ bearerAuth: [] }],
        response: {
          200: myReviewsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const result = await reviewsService.getMyReviews(authUser.userId);
      return reply.status(200).send(result);
    },
  );

  typedApp.get(
    '/api/v1/musicians/:userId/reviews',
    {
      schema: {
        tags: ['Reviews', 'Musicians'],
        summary: 'Public verified reviews and rating summary for a musician',
        params: z.object({ userId: uuidSchema }),
        querystring: listMusicianReviewsQuerySchema,
        response: {
          200: musicianReviewsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await reviewsService.listMusicianReviews(request.params.userId, request.query);
      return reply.status(200).send(result);
    },
  );
}
