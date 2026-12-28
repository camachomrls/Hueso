import { z } from 'zod';
import {
  blockedDateSourceSchema,
  planTierSchema,
  portfolioPlatformSchema,
  proficiencyLevelSchema,
} from '../enums.js';
import { genreSchema, instrumentSchema, municipalitySchema, stateSchema } from './catalogs.js';
import { isoDateTimeSchema, localTimeSchema, uuidSchema, whatsappPhoneSchema } from './common.js';

export const profileInstrumentInputSchema = z.object({
  instrumentId: z.number().int().positive(),
  proficiencyLevel: proficiencyLevelSchema.default('INTERMEDIATE'),
  isPrimary: z.boolean(),
});
export type ProfileInstrumentInput = z.infer<typeof profileInstrumentInputSchema>;

export const profilePortfolioLinkInputSchema = z.object({
  platform: portfolioPlatformSchema,
  label: z
    .string()
    .trim()
    .max(60, { message: 'La etiqueta no puede exceder 60 caracteres' })
    .optional(),
  url: z
    .string()
    .trim()
    .url({ message: 'Ingresa una URL válida' })
    .refine((val) => val.startsWith('https://'), {
      message: 'El enlace debe iniciar con https://',
    }),
});
export type ProfilePortfolioLinkInput = z.infer<typeof profilePortfolioLinkInputSchema>;

export const updateMyProfileRequestSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, { message: 'Tu nombre debe tener al menos 2 caracteres' })
      .max(120, { message: 'Tu nombre no puede exceder 120 caracteres' }),
    municipalityId: z.number().int().positive({ message: 'Selecciona tu municipio' }),
    bio: z
      .string()
      .trim()
      .max(600, { message: 'La semblanza no puede exceder 600 caracteres' })
      .nullable()
      .optional(),
    yearsExperience: z
      .number()
      .int()
      .min(0, { message: 'Los años de experiencia no pueden ser negativos' })
      .max(80, { message: 'Ingresa un número válido de años de experiencia' }),
    whatsappPhone: whatsappPhoneSchema.nullable().optional(),
    ownsInstrument: z.boolean(),
    ownsTransportation: z.boolean(),
    instruments: z
      .array(profileInstrumentInputSchema)
      .max(10, { message: 'Puedes registrar hasta 10 instrumentos' }),
    genreIds: z
      .array(z.number().int().positive())
      .max(15, { message: 'Puedes seleccionar hasta 15 géneros' }),
    portfolioLinks: z
      .array(profilePortfolioLinkInputSchema)
      .max(6, { message: 'Puedes agregar hasta 6 enlaces de portafolio' }),
  })
  .superRefine((data, ctx) => {
    const instrumentIds = data.instruments.map((item) => item.instrumentId);
    if (new Set(instrumentIds).size !== instrumentIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['instruments'],
        message: 'No puedes repetir el mismo instrumento en tu perfil',
      });
    }

    if (data.instruments.length > 0) {
      const primaryCount = data.instruments.filter((item) => item.isPrimary).length;
      if (primaryCount !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['instruments'],
          message: 'Debes marcar exactamente un instrumento como principal',
        });
      }
    }

    if (new Set(data.genreIds).size !== data.genreIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['genreIds'],
        message: 'No puedes repetir géneros musicales',
      });
    }
  });
export type UpdateMyProfileRequest = z.infer<typeof updateMyProfileRequestSchema>;

export const patchMyProfileRequestSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, { message: 'Tu nombre debe tener al menos 2 caracteres' })
      .max(120, { message: 'Tu nombre no puede exceder 120 caracteres' })
      .optional(),
    municipalityId: z.number().int().positive({ message: 'Selecciona tu municipio' }).optional(),
    bio: z
      .string()
      .trim()
      .max(600, { message: 'La semblanza no puede exceder 600 caracteres' })
      .nullable()
      .optional(),
    yearsExperience: z
      .number()
      .int()
      .min(0, { message: 'Los años de experiencia no pueden ser negativos' })
      .max(80, { message: 'Ingresa un número válido de años de experiencia' })
      .optional(),
    whatsappPhone: whatsappPhoneSchema.nullable().optional(),
    ownsInstrument: z.boolean().optional(),
    ownsTransportation: z.boolean().optional(),
    instruments: z
      .array(profileInstrumentInputSchema)
      .max(10, { message: 'Puedes registrar hasta 10 instrumentos' })
      .optional(),
    genreIds: z
      .array(z.number().int().positive())
      .max(15, { message: 'Puedes seleccionar hasta 15 géneros' })
      .optional(),
    portfolioLinks: z
      .array(profilePortfolioLinkInputSchema)
      .max(6, { message: 'Puedes agregar hasta 6 enlaces de portafolio' })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.instruments) {
      const instrumentIds = data.instruments.map((item) => item.instrumentId);
      if (new Set(instrumentIds).size !== instrumentIds.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['instruments'],
          message: 'No puedes repetir el mismo instrumento en tu perfil',
        });
      }

      if (data.instruments.length > 0) {
        const primaryCount = data.instruments.filter((item) => item.isPrimary).length;
        if (primaryCount !== 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['instruments'],
            message: 'Debes marcar exactamente un instrumento como principal',
          });
        }
      }
    }

    if (data.genreIds && new Set(data.genreIds).size !== data.genreIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['genreIds'],
        message: 'No puedes repetir géneros musicales',
      });
    }
  });
export type PatchMyProfileRequest = z.infer<typeof patchMyProfileRequestSchema>;

export const uploadAvatarResponseSchema = z.object({
  avatarUrl: z.string().url(),
});
export type UploadAvatarResponse = z.infer<typeof uploadAvatarResponseSchema>;

export const uploadBannerResponseSchema = z.object({
  bannerUrl: z.string().url(),
});
export type UploadBannerResponse = z.infer<typeof uploadBannerResponseSchema>;

export const weeklyAvailabilitySlotSchema = z
  .object({
    dayOfWeek: z.number().int().min(1).max(7),
    startTime: localTimeSchema,
    endTime: localTimeSchema,
    isAvailable: z.boolean(),
  })
  .refine((slot) => slot.endTime > slot.startTime, {
    message: 'La hora de fin debe ser posterior a la hora de inicio',
    path: ['endTime'],
  });
export type WeeklyAvailabilitySlotDto = z.infer<typeof weeklyAvailabilitySlotSchema>;

export const updateWeeklyAvailabilityRequestSchema = z
  .object({
    slots: z.array(weeklyAvailabilitySlotSchema).max(7),
  })
  .refine((data) => new Set(data.slots.map((s) => s.dayOfWeek)).size === data.slots.length, {
    message: 'No puedes repetir el mismo día de la semana',
    path: ['slots'],
  });
export type UpdateWeeklyAvailabilityRequest = z.infer<typeof updateWeeklyAvailabilityRequestSchema>;

export const createBlockedDateRequestSchema = z
  .object({
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
    reason: z
      .string()
      .trim()
      .max(255, { message: 'El motivo no puede exceder 255 caracteres' })
      .optional(),
  })
  .refine((data) => Date.parse(data.endsAt) > Date.parse(data.startsAt), {
    message: 'La fecha de fin debe ser posterior a la fecha de inicio',
    path: ['endsAt'],
  });
export type CreateBlockedDateRequest = z.infer<typeof createBlockedDateRequestSchema>;

export const blockedDatesQuerySchema = z.object({
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
});
export type BlockedDatesQuery = z.infer<typeof blockedDatesQuerySchema>;

export const blockedDateSchema = z.object({
  id: uuidSchema,
  startsAt: z.string(),
  endsAt: z.string(),
  source: blockedDateSourceSchema,
  gigId: uuidSchema.nullable(),
  reason: z.string().nullable(),
});
export type BlockedDateDto = z.infer<typeof blockedDateSchema>;

export const profileInstrumentDtoSchema = z.object({
  instrument: instrumentSchema,
  proficiencyLevel: proficiencyLevelSchema,
  isPrimary: z.boolean(),
});
export type ProfileInstrumentDto = z.infer<typeof profileInstrumentDtoSchema>;

export const profilePortfolioLinkDtoSchema = z.object({
  id: uuidSchema,
  platform: portfolioPlatformSchema,
  label: z.string(),
  url: z.string().url(),
  sortOrder: z.number().int(),
});
export type ProfilePortfolioLinkDto = z.infer<typeof profilePortfolioLinkDtoSchema>;

export const profileLocationDtoSchema = z.object({
  municipality: municipalitySchema,
  state: stateSchema,
});
export type ProfileLocationDto = z.infer<typeof profileLocationDtoSchema>;

export const publicProfileSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  bannerUrl: z.string().nullable(),
  location: profileLocationDtoSchema.nullable(),
  bio: z.string().nullable(),
  yearsExperience: z.number().int(),
  ownsInstrument: z.boolean(),
  ownsTransportation: z.boolean(),
  isVerified: z.boolean(),
  isProfileComplete: z.boolean(),
  instruments: z.array(profileInstrumentDtoSchema),
  genres: z.array(genreSchema),
  portfolioLinks: z.array(profilePortfolioLinkDtoSchema),
  averageRating: z.number().nullable(),
  reviewsCount: z.number().int().min(0),
});
export type PublicProfileDto = z.infer<typeof publicProfileSchema>;

export const myProfileSchema = publicProfileSchema.extend({
  whatsappPhone: z.string().nullable(),
  planTier: planTierSchema,
  weeklyAvailability: z.array(weeklyAvailabilitySlotSchema),
});
export type MyProfileDto = z.infer<typeof myProfileSchema>;
