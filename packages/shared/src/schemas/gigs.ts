import { z } from 'zod';
import { dressCodeSchema, gigStatusSchema, priorityTierSchema } from '../enums.js';
import { genreSchema, instrumentSchema, municipalitySchema, stateSchema } from './catalogs.js';
import { isoDateSchema, localTimeSchema, paginationQuerySchema, uuidSchema } from './common.js';
import { myApplicationSchema } from './applications.js';

export const createGigRequestSchema = z
  .object({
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
    eventDate: isoDateSchema,
    startTime: localTimeSchema,
    endTime: localTimeSchema,
    estimatedPayMxn: z
      .number()
      .int({ message: 'El pago debe ser una cantidad entera en MXN' })
      .min(100, { message: 'El pago estimado debe ser de al menos $100 MXN' })
      .max(500000, { message: 'El pago excede el límite permitido' }),
    dressCode: dressCodeSchema,
    dressCodeNotes: z
      .string()
      .trim()
      .max(160, { message: 'Las notas de vestimenta no pueden exceder 160 caracteres' })
      .optional(),
    slotsNeeded: z.number().int().min(1).max(20).default(1),
    isUrgent: z.boolean().default(false),
    notes: z
      .string()
      .trim()
      .max(1500, { message: 'Las notas no pueden exceder 1,500 caracteres' })
      .optional(),
    instrumentIds: z
      .array(z.number().int().positive())
      .min(1, { message: 'Selecciona al menos un instrumento requerido' })
      .max(10),
    primaryInstrumentId: z.number().int().positive().optional(),
    genreIds: z
      .array(z.number().int().positive())
      .min(1, { message: 'Selecciona al menos un género musical' })
      .max(8),
  })
  .superRefine((data, ctx) => {
    if (new Set(data.instrumentIds).size !== data.instrumentIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['instrumentIds'],
        message: 'No puedes repetir instrumentos requeridos',
      });
    }
    if (new Set(data.genreIds).size !== data.genreIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['genreIds'],
        message: 'No puedes repetir géneros musicales',
      });
    }
    if (data.primaryInstrumentId && !data.instrumentIds.includes(data.primaryInstrumentId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryInstrumentId'],
        message: 'El instrumento principal debe estar en la lista de instrumentos requeridos',
      });
    }
  });
export type CreateGigRequest = z.infer<typeof createGigRequestSchema>;

export const updateGigSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(4, { message: 'El título debe tener al menos 4 caracteres' })
      .max(120, { message: 'El título no puede exceder 120 caracteres' })
      .optional(),
    municipalityId: z
      .number()
      .int()
      .positive({ message: 'Selecciona el municipio del evento' })
      .optional(),
    zoneDetail: z
      .string()
      .trim()
      .max(140, { message: 'La zona o colonia no puede exceder 140 caracteres' })
      .nullable()
      .optional(),
    eventDate: isoDateSchema.optional(),
    startTime: localTimeSchema.optional(),
    endTime: localTimeSchema.optional(),
    estimatedPayMxn: z
      .number()
      .int({ message: 'El pago debe ser una cantidad entera en MXN' })
      .min(100, { message: 'El pago estimado debe ser de al menos $100 MXN' })
      .max(500000, { message: 'El pago excede el límite permitido' })
      .optional(),
    dressCode: dressCodeSchema.optional(),
    dressCodeNotes: z
      .string()
      .trim()
      .max(160, { message: 'Las notas de vestimenta no pueden exceder 160 caracteres' })
      .nullable()
      .optional(),
    slotsNeeded: z.number().int().min(1).max(20).optional(),
    isUrgent: z.boolean().optional(),
    notes: z
      .string()
      .trim()
      .max(1500, { message: 'Las notas no pueden exceder 1,500 caracteres' })
      .nullable()
      .optional(),
    instrumentIds: z
      .array(z.number().int().positive())
      .min(1, { message: 'Selecciona al menos un instrumento requerido' })
      .max(10)
      .optional(),
    primaryInstrumentId: z.number().int().positive().nullable().optional(),
    genreIds: z
      .array(z.number().int().positive())
      .min(1, { message: 'Selecciona al menos un género musical' })
      .max(8)
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.instrumentIds && new Set(data.instrumentIds).size !== data.instrumentIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['instrumentIds'],
        message: 'No puedes repetir instrumentos requeridos',
      });
    }
    if (data.genreIds && new Set(data.genreIds).size !== data.genreIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['genreIds'],
        message: 'No puedes repetir géneros musicales',
      });
    }
    if (
      data.primaryInstrumentId &&
      data.instrumentIds &&
      !data.instrumentIds.includes(data.primaryInstrumentId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryInstrumentId'],
        message: 'El instrumento principal debe estar en la lista de instrumentos requeridos',
      });
    }
  });
export const updateGigRequestSchema = updateGigSchema;
export type UpdateGigRequest = z.infer<typeof updateGigSchema>;

export const listGigsQuerySchema = paginationQuerySchema.extend({
  instrumentId: z.coerce.number().int().positive().optional(),
  genreId: z.coerce.number().int().positive().optional(),
  stateId: z.coerce.number().int().positive().optional(),
  municipalityId: z.coerce.number().int().positive().optional(),
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  urgentOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((val) => val === true || val === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
});
export type ListGigsQuery = z.infer<typeof listGigsQuerySchema>;

export const listMyGigsQuerySchema = paginationQuerySchema.extend({
  status: gigStatusSchema.optional(),
});
export type ListMyGigsQuery = z.infer<typeof listMyGigsQuerySchema>;

export const updateGigStatusRequestSchema = z.object({
  status: z.enum(['OPEN', 'FILLED', 'CANCELLED']),
});
export type UpdateGigStatusRequest = z.infer<typeof updateGigStatusRequestSchema>;

export const gigOrganizerSummarySchema = z.object({
  userId: uuidSchema,
  profileId: uuidSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  isVerified: z.boolean(),
  averageRating: z.number().nullable(),
  reviewsCount: z.number().int().min(0),
});
export type GigOrganizerSummaryDto = z.infer<typeof gigOrganizerSummarySchema>;

export const gigSummarySchema = z.object({
  id: uuidSchema,
  title: z.string(),
  municipality: municipalitySchema,
  state: stateSchema,
  zoneDetail: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  eventDate: isoDateSchema,
  startTime: localTimeSchema,
  endTime: localTimeSchema,
  endsNextDay: z.boolean(),
  estimatedPayMxn: z.number().int(),
  dressCode: dressCodeSchema,
  slotsNeeded: z.number().int(),
  acceptedCount: z.number().int(),
  applicantsCount: z.number().int(),
  isUrgent: z.boolean(),
  priorityTier: priorityTierSchema,
  boostExpiresAt: z.string().nullable(),
  status: gigStatusSchema,
  instruments: z.array(
    z.object({
      instrument: instrumentSchema,
      isPrimary: z.boolean(),
    }),
  ),
  genres: z.array(genreSchema),
  organizer: gigOrganizerSummarySchema,
  hasApplied: z.boolean().optional(),
  createdAt: z.string(),
});
export type GigSummaryDto = z.infer<typeof gigSummarySchema>;

export const myGigSummarySchema = gigSummarySchema.extend({
  pendingCount: z.number().int(),
});
export type MyGigSummaryDto = z.infer<typeof myGigSummarySchema>;

export const gigDetailSchema = gigSummarySchema.extend({
  dressCodeNotes: z.string().nullable(),
  notes: z.string().nullable(),
  viewerContext: z
    .object({
      isOwner: z.boolean(),
      myApplication: myApplicationSchema.nullable(),
      canReviewOrganizer: z.boolean(),
      hasReviewedOrganizer: z.boolean(),
    })
    .optional(),
});
export type GigDetailDto = z.infer<typeof gigDetailSchema>;
