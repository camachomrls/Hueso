import {
  createPaginatedResponseSchema,
  listMusiciansQuerySchema,
  musicianCalendarQuerySchema,
  musicianCalendarResponseSchema,
  musicianDirectoryCardSchema,
  publicMusicianProfileSchema,
  uuidSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { ProfilesService } from '../../application/profiles/profiles.service.js';

export interface MusiciansRoutesOptions {
  profilesService: ProfilesService;
}

export async function registerMusiciansRoutes(
  app: FastifyInstance,
  options: MusiciansRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { profilesService } = options;

  typedApp.get(
    '/api/v1/musicians',
    {
      schema: {
        tags: ['Musicians'],
        summary: 'Public musician directory with filters (never exposes phone or email)',
        querystring: listMusiciansQuerySchema,
        response: {
          200: createPaginatedResponseSchema(musicianDirectoryCardSchema),
        },
      },
    },
    async (request, reply) => {
      const result = await profilesService.listMusicians(request.query);
      return reply.status(200).send(result);
    },
  );

  typedApp.get(
    '/api/v1/musicians/:userId',
    {
      schema: {
        tags: ['Musicians'],
        summary: 'Get public musician profile by user ID (never exposes phone or email)',
        params: z.object({ userId: uuidSchema }),
        response: {
          200: publicMusicianProfileSchema,
        },
      },
    },
    async (request, reply) => {
      const profile = await profilesService.getPublicMusicianByUserId(request.params.userId);
      return reply.status(200).send(profile);
    },
  );

  typedApp.get(
    '/api/v1/musicians/:userId/calendar',
    {
      schema: {
        tags: ['Musicians'],
        summary: 'Get public privacy-safe monthly availability calendar for a musician',
        params: z.object({ userId: uuidSchema }),
        querystring: musicianCalendarQuerySchema,
        response: {
          200: musicianCalendarResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const calendar = await profilesService.getMusicianCalendar(
        request.params.userId,
        request.query.month,
      );
      return reply.status(200).send(calendar);
    },
  );
}
