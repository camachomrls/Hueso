import {
  applicationDecisionRequestSchema,
  applicationStatusSchema,
  createApplicationRequestSchema,
  createPaginatedResponseSchema,
  listApplicationsQuerySchema,
  myApplicationSchema,
  organizerApplicationSchema,
  revokeApplicationRequestSchema,
  uuidSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { ApplicationsService } from '../../application/applications/applications.service.js';
import { getRequiredAuthUser, requireAuth } from '../plugins/auth-guard.js';

export interface ApplicationsRoutesOptions {
  applicationsService: ApplicationsService;
}

export async function registerApplicationsRoutes(
  app: FastifyInstance,
  options: ApplicationsRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { applicationsService } = options;

  typedApp.post(
    '/api/v1/gigs/:gigId/applications',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Applications'],
        summary: 'Apply to an open gig',
        security: [{ bearerAuth: [] }],
        params: z.object({ gigId: uuidSchema }),
        body: createApplicationRequestSchema,
        response: {
          201: myApplicationSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const created = await applicationsService.applyToGig({
        gigId: request.params.gigId,
        applicantUserId: authUser.userId,
        input: request.body,
      });
      return reply.status(201).send(created);
    },
  );

  typedApp.get(
    '/api/v1/gigs/:gigId/applications',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Applications'],
        summary: 'List applications for a gig owned by the authenticated organizer',
        security: [{ bearerAuth: [] }],
        params: z.object({ gigId: uuidSchema }),
        querystring: z.object({ status: applicationStatusSchema.optional() }),
        response: {
          200: z.object({ data: z.array(organizerApplicationSchema) }),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const data = await applicationsService.listGigApplications({
        gigId: request.params.gigId,
        organizerUserId: authUser.userId,
        status: request.query.status,
      });
      return reply.status(200).send({ data });
    },
  );

  typedApp.get(
    '/api/v1/applications/mine',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Applications'],
        summary: 'List applications submitted by the authenticated musician',
        security: [{ bearerAuth: [] }],
        querystring: listApplicationsQuerySchema,
        response: {
          200: createPaginatedResponseSchema(myApplicationSchema),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const result = await applicationsService.listMyApplications({
        applicantUserId: authUser.userId,
        query: request.query,
      });
      return reply.status(200).send(result);
    },
  );

  typedApp.patch(
    '/api/v1/applications/:applicationId/decision',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Applications'],
        summary: 'Accept or reject a pending application (organizer only)',
        security: [{ bearerAuth: [] }],
        params: z.object({ applicationId: uuidSchema }),
        body: applicationDecisionRequestSchema,
        response: {
          200: organizerApplicationSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const decided = await applicationsService.decideApplication({
        applicationId: request.params.applicationId,
        organizerUserId: authUser.userId,
        decision: request.body.decision,
      });
      return reply.status(200).send(decided);
    },
  );

  typedApp.patch(
    '/api/v1/applications/:applicationId/withdraw',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Applications'],
        summary: 'Withdraw a pending application (applicant only)',
        security: [{ bearerAuth: [] }],
        params: z.object({ applicationId: uuidSchema }),
        response: {
          200: myApplicationSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const withdrawn = await applicationsService.withdrawApplication({
        applicationId: request.params.applicationId,
        applicantUserId: authUser.userId,
      });
      return reply.status(200).send(withdrawn);
    },
  );

  typedApp.patch(
    '/api/v1/applications/:applicationId/revoke',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Applications'],
        summary: 'Revoke an accepted musician on dropout, release block, and reopen gig',
        security: [{ bearerAuth: [] }],
        params: z.object({ applicationId: uuidSchema }),
        body: revokeApplicationRequestSchema,
        response: {
          200: organizerApplicationSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const revoked = await applicationsService.revokeApplication({
        applicationId: request.params.applicationId,
        organizerUserId: authUser.userId,
        reopenGig: request.body.reopenGig,
      });
      return reply.status(200).send(revoked);
    },
  );
}
