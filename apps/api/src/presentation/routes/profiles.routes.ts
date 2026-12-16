import {
  blockedDateSchema,
  blockedDatesQuerySchema,
  createBlockedDateRequestSchema,
  myProfileSchema,
  publicProfileSchema,
  updateMyProfileRequestSchema,
  updateWeeklyAvailabilityRequestSchema,
  uuidSchema,
  weeklyAvailabilitySlotSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { ProfilesService } from '../../application/profiles/profiles.service.js';
import { getRequiredAuthUser, requireAuth } from '../plugins/auth-guard.js';

export interface ProfilesRoutesOptions {
  profilesService: ProfilesService;
}

export async function registerProfilesRoutes(
  app: FastifyInstance,
  options: ProfilesRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { profilesService } = options;

  typedApp.get(
    '/api/v1/profiles/me',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Get authenticated musician profile',
        security: [{ bearerAuth: [] }],
        response: {
          200: myProfileSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const profile = await profilesService.getMyProfile(authUser.userId);
      return reply.status(200).send(profile);
    },
  );

  typedApp.put(
    '/api/v1/profiles/me',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Update authenticated musician profile',
        security: [{ bearerAuth: [] }],
        body: updateMyProfileRequestSchema,
        response: {
          200: myProfileSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const profile = await profilesService.updateMyProfile(authUser.userId, request.body);
      return reply.status(200).send(profile);
    },
  );

  typedApp.put(
    '/api/v1/profiles/me/availability/weekly',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Replace recurring weekly availability schedule',
        security: [{ bearerAuth: [] }],
        body: updateWeeklyAvailabilityRequestSchema,
        response: {
          200: z.object({ slots: z.array(weeklyAvailabilitySlotSchema) }),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const slots = await profilesService.replaceWeeklyAvailability(
        authUser.userId,
        request.body.slots,
      );
      return reply.status(200).send({ slots });
    },
  );

  typedApp.get(
    '/api/v1/profiles/me/availability/blocked',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'List authenticated musician blocked date ranges',
        security: [{ bearerAuth: [] }],
        querystring: blockedDatesQuerySchema,
        response: {
          200: z.object({ data: z.array(blockedDateSchema) }),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const data = await profilesService.listBlockedDates(authUser.userId, request.query);
      return reply.status(200).send({ data });
    },
  );

  typedApp.post(
    '/api/v1/profiles/me/availability/blocked',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Create a manual blocked date range',
        security: [{ bearerAuth: [] }],
        body: createBlockedDateRequestSchema,
        response: {
          201: blockedDateSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const created = await profilesService.createManualBlockedDate(authUser.userId, request.body);
      return reply.status(201).send(created);
    },
  );

  typedApp.delete(
    '/api/v1/profiles/me/availability/blocked/:slotId',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Delete a manual blocked date range',
        security: [{ bearerAuth: [] }],
        params: z.object({ slotId: uuidSchema }),
        response: {
          204: z.void().describe('Bloqueo eliminado'),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      await profilesService.deleteManualBlockedDate(authUser.userId, request.params.slotId);
      return reply.status(204).send();
    },
  );

  typedApp.get(
    '/api/v1/profiles/:profileId',
    {
      schema: {
        tags: ['Profiles'],
        summary: 'Get public musician profile (never exposes phone or email)',
        params: z.object({ profileId: uuidSchema }),
        response: {
          200: publicProfileSchema,
        },
      },
    },
    async (request, reply) => {
      const profile = await profilesService.getPublicProfile(request.params.profileId);
      return reply.status(200).send(profile);
    },
  );
}
