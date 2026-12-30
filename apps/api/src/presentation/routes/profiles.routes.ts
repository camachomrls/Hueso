import {
  ERROR_CODES,
  blockedDateSchema,
  blockedDatesQuerySchema,
  createBlockedDateRequestSchema,
  myProfileSchema,
  patchMyProfileRequestSchema,
  publicProfileSchema,
  updateMyProfileRequestSchema,
  updateWeeklyAvailabilityRequestSchema,
  uploadAvatarResponseSchema,
  uploadBannerResponseSchema,
  uuidSchema,
  weeklyAvailabilitySlotSchema,
} from '@hueso/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { ProfilesService } from '../../application/profiles/profiles.service.js';
import { AppError } from '../../domain/errors/app-error.js';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES,
  type AllowedMediaMimeType,
} from '../../domain/ports/media-storage.port.js';
import { getRequiredAuthUser, requireAuth } from '../plugins/auth-guard.js';

export interface ProfilesRoutesOptions {
  profilesService: ProfilesService;
  defaultPort?: number;
}

function isAllowedMediaMimeType(mimeType: string): mimeType is AllowedMediaMimeType {
  return (ALLOWED_MEDIA_MIME_TYPES as readonly string[]).includes(mimeType);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export function detectImageMimeFromMagicBytes(buffer: Buffer): AllowedMediaMimeType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 8 && PNG_SIGNATURE.every((byte, idx) => buffer[idx] === byte)) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

async function readMultipartImage(
  request: FastifyRequest,
  limits: { maxBytes: number; maxSizeLabel: string },
): Promise<{ buffer: Buffer; mimeType: AllowedMediaMimeType }> {
  if (!request.isMultipart()) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'Envía la imagen usando multipart/form-data.',
    });
  }

  const file = await request.file({ limits: { fileSize: limits.maxBytes } });
  if (!file) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'No se recibió ningún archivo de imagen.',
    });
  }

  if (!isAllowedMediaMimeType(file.mimetype)) {
    file.file.resume();
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'Formato no permitido. Usa una imagen JPG, PNG o WebP.',
    });
  }

  let buffer: Buffer;
  try {
    buffer = await file.toBuffer();
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : undefined;
    if (code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new AppError({
        code: ERROR_CODES.VALIDATION_ERROR,
        statusCode: 400,
        message: `La imagen supera el tamaño máximo permitido de ${limits.maxSizeLabel}.`,
      });
    }
    throw err;
  }

  if (file.file.truncated || buffer.length > limits.maxBytes) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: `La imagen supera el tamaño máximo permitido de ${limits.maxSizeLabel}.`,
    });
  }

  if (buffer.length === 0) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'El archivo de imagen está vacío.',
    });
  }

  const detectedMime = detectImageMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'El archivo no corresponde a una imagen válida (JPG, PNG o WebP).',
    });
  }

  return { buffer, mimeType: detectedMime };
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

  typedApp.patch(
    '/api/v1/profiles/me',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Partially update authenticated musician profile',
        security: [{ bearerAuth: [] }],
        body: patchMyProfileRequestSchema,
        response: {
          200: myProfileSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const profile = await profilesService.patchMyProfile(authUser.userId, request.body);
      return reply.status(200).send(profile);
    },
  );

  typedApp.post(
    '/api/v1/profiles/me/avatar',
    {
      config: {
        rateLimit: { max: 5, timeWindow: '1 minute' },
      },
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Upload or replace authenticated musician avatar (JPEG/PNG/WebP, max 3MB)',
        security: [{ bearerAuth: [] }],
        consumes: ['multipart/form-data'],
        response: {
          200: uploadAvatarResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const { buffer, mimeType } = await readMultipartImage(request, {
        maxBytes: MAX_AVATAR_BYTES,
        maxSizeLabel: '3MB',
      });

      const host = request.headers.host ?? `localhost:${options.defaultPort ?? 3000}`;
      const publicBaseUrl = `${request.protocol}://${host}`;
      const result = await profilesService.uploadAvatar({
        userId: authUser.userId,
        buffer,
        mimeType,
        publicBaseUrl,
      });

      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    '/api/v1/profiles/me/banner',
    {
      config: {
        rateLimit: { max: 5, timeWindow: '1 minute' },
      },
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Upload or replace authenticated musician cover banner (JPEG/PNG/WebP, max 5MB)',
        security: [{ bearerAuth: [] }],
        consumes: ['multipart/form-data'],
        response: {
          200: uploadBannerResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      const { buffer, mimeType } = await readMultipartImage(request, {
        maxBytes: MAX_BANNER_BYTES,
        maxSizeLabel: '5MB',
      });

      const host = request.headers.host ?? `localhost:${options.defaultPort ?? 3000}`;
      const publicBaseUrl = `${request.protocol}://${host}`;
      const result = await profilesService.uploadBanner({
        userId: authUser.userId,
        buffer,
        mimeType,
        publicBaseUrl,
      });

      return reply.status(200).send(result);
    },
  );

  typedApp.delete(
    '/api/v1/profiles/me/banner',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['Profiles'],
        summary: 'Remove authenticated musician cover banner and revert to default stage backdrop',
        security: [{ bearerAuth: [] }],
        response: {
          204: z.void().describe('Portada eliminada'),
        },
      },
    },
    async (request, reply) => {
      const authUser = getRequiredAuthUser(request);
      await profilesService.deleteBanner(authUser.userId);
      return reply.status(204).send();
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
