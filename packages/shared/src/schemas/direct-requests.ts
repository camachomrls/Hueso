import { z } from 'zod';
import { directRequestStatusSchema, dressCodeSchema } from '../enums.js';
import { whatsappHandoffSchema } from './applications.js';
import { genreSchema, instrumentSchema, municipalitySchema, stateSchema } from './catalogs.js';
import { isoDateSchema, localTimeSchema, paginationQuerySchema, uuidSchema } from './common.js';
import { profileLocationDtoSchema } from './profiles.js';

export const createDirectRequestSchema = z.object({
  musicianId: uuidSchema,
  title: z
    .string()
    .trim()
    .min(4, { message: 'El título debe tener al menos 4 caracteres' })
    .max(120, { message: 'El título no puede exceder 120 caracteres' }),
  municipalityId: z.number().int().positive({ message: 'Selecciona el municipio del evento' }),
  zoneDetail: z
    .string()
    .trim()
    .max(140, { message: 'La zona o colonia no puede exceder 140 caracteres' })
    .optional(),
  instrumentId: z.number().int().positive({ message: 'Selecciona el instrumento requerido' }),
  genreId: z.number().int().positive().nullable().optional(),
  eventDate: isoDateSchema,
  startTime: localTimeSchema,
  endTime: localTimeSchema,
  offeredPayMxn: z
    .number()
    .int({ message: 'El pago ofrecido debe ser una cantidad entera en MXN' })
    .min(100, { message: 'El pago ofrecido debe ser de al menos $100 MXN' })
    .max(500000, { message: 'El pago excede el límite permitido' }),
  dressCode: dressCodeSchema,
  dressCodeNotes: z
    .string()
    .trim()
    .max(160, { message: 'Las notas de vestimenta no pueden exceder 160 caracteres' })
    .optional(),
  notes: z
    .string()
    .trim()
    .max(1500, { message: 'Las notas no pueden exceder 1,500 caracteres' })
    .optional(),
});
export type CreateDirectRequest = z.infer<typeof createDirectRequestSchema>;

export const respondDirectRequestSchema = z.object({
  responseNote: z
    .string()
    .trim()
    .max(500, { message: 'La respuesta no puede exceder 500 caracteres' })
    .optional(),
});
export type RespondDirectRequest = z.infer<typeof respondDirectRequestSchema>;

export const listDirectRequestsQuerySchema = paginationQuerySchema.extend({
  status: directRequestStatusSchema.optional(),
});
export type ListDirectRequestsQuery = z.infer<typeof listDirectRequestsQuerySchema>;

export const directRequestCounterpartySchema = z.object({
  userId: uuidSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  isVerified: z.boolean(),
  location: profileLocationDtoSchema.nullable(),
});
export type DirectRequestCounterpartyDto = z.infer<typeof directRequestCounterpartySchema>;

export const directRequestSchema = z.object({
  id: uuidSchema,
  requesterId: uuidSchema,
  musicianId: uuidSchema,
  title: z.string(),
  municipality: municipalitySchema,
  state: stateSchema,
  zoneDetail: z.string().nullable(),
  instrument: instrumentSchema,
  genre: genreSchema.nullable(),
  eventDate: isoDateSchema,
  startTime: localTimeSchema,
  endTime: localTimeSchema,
  endsNextDay: z.boolean(),
  startsAt: z.string(),
  endsAt: z.string(),
  offeredPayMxn: z.number().int(),
  dressCode: dressCodeSchema,
  dressCodeNotes: z.string().nullable(),
  notes: z.string().nullable(),
  responseNote: z.string().nullable(),
  status: directRequestStatusSchema,
  respondedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  counterparty: directRequestCounterpartySchema,
  whatsappHandoff: whatsappHandoffSchema.nullable(),
  whatsappHandoffUrl: z.string().url().nullable(),
  canReview: z.boolean(),
  hasReviewed: z.boolean(),
});
export type DirectRequestDto = z.infer<typeof directRequestSchema>;
