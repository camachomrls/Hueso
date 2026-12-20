import { z } from 'zod';
import { experienceLevelQuerySchema, proficiencyLevelSchema } from '../enums.js';
import { genreSchema } from './catalogs.js';
import { paginationQuerySchema, uuidSchema } from './common.js';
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
});
export type MusicianDirectoryCardDto = z.infer<typeof musicianDirectoryCardSchema>;

export const publicMusicianProfileSchema = publicProfileSchema.extend({
  completedGigsCount: z.number().int().min(0),
});
export type PublicMusicianProfileDto = z.infer<typeof publicMusicianProfileSchema>;
