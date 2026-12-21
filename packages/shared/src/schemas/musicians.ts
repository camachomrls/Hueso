import { z } from 'zod';
import {
  calendarBusyReasonSchema,
  calendarDayStatusSchema,
  experienceLevelQuerySchema,
  musicianSortSchema,
  proficiencyLevelSchema,
} from '../enums.js';
import { genreSchema } from './catalogs.js';
import { isoDateSchema, paginationQuerySchema, uuidSchema } from './common.js';
import {
  profileInstrumentDtoSchema,
  profileLocationDtoSchema,
  publicProfileSchema,
} from './profiles.js';

export const listMusiciansQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  instrumentId: z.coerce.number().int().positive().optional(),
  genreId: z.coerce.number().int().positive().optional(),
  stateId: z.coerce.number().int().positive().optional(),
  municipalityId: z.coerce.number().int().positive().optional(),
  proficiencyLevel: proficiencyLevelSchema.optional(),
  experienceLevel: experienceLevelQuerySchema.optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  sort: musicianSortSchema.optional(),
});
export type ListMusiciansQuery = z.infer<typeof listMusiciansQuerySchema>;

export const musicianDirectoryCardSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  bio: z.string().nullable(),
  yearsExperience: z.number().int(),
  ownsInstrument: z.boolean(),
  ownsTransportation: z.boolean(),
  isVerified: z.boolean(),
  location: profileLocationDtoSchema.nullable(),
  instruments: z.array(profileInstrumentDtoSchema),
  genres: z.array(genreSchema),
  linksCount: z.number().int().min(0),
  averageRating: z.number().nullable(),
  reviewsCount: z.number().int().min(0),
});
export type MusicianDirectoryCardDto = z.infer<typeof musicianDirectoryCardSchema>;

export const publicMusicianProfileSchema = publicProfileSchema.extend({
  completedGigsCount: z.number().int().min(0),
});
export type PublicMusicianProfileDto = z.infer<typeof publicMusicianProfileSchema>;

export const yearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Usa el formato de mes AAAA-MM' });

export const musicianCalendarQuerySchema = z.object({
  month: yearMonthSchema.optional(),
});
export type MusicianCalendarQuery = z.infer<typeof musicianCalendarQuerySchema>;

export const calendarBusyWindowSchema = z.object({
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/),
  reason: calendarBusyReasonSchema,
});
export type CalendarBusyWindowDto = z.infer<typeof calendarBusyWindowSchema>;

export const musicianCalendarDaySchema = z.object({
  date: isoDateSchema,
  status: calendarDayStatusSchema,
  reasons: z.array(calendarBusyReasonSchema),
  busyWindows: z.array(calendarBusyWindowSchema),
});
export type MusicianCalendarDayDto = z.infer<typeof musicianCalendarDaySchema>;

export const musicianCalendarResponseSchema = z.object({
  userId: uuidSchema,
  month: yearMonthSchema,
  timezone: z.string(),
  days: z.array(musicianCalendarDaySchema),
});
export type MusicianCalendarResponseDto = z.infer<typeof musicianCalendarResponseSchema>;
