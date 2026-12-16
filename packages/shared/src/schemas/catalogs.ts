import { z } from 'zod';
import { instrumentCategorySchema } from '../enums.js';

export const stateSchema = z.object({
  id: z.number().int().positive(),
  code: z.string(),
  name: z.string(),
  ianaTimezone: z.string(),
  isPriority: z.boolean(),
});
export type StateDto = z.infer<typeof stateSchema>;

export const municipalitySchema = z.object({
  id: z.number().int().positive(),
  stateId: z.number().int().positive(),
  name: z.string(),
  slug: z.string(),
  searchAliases: z.string().nullable().optional(),
  isPriority: z.boolean(),
});
export type MunicipalityDto = z.infer<typeof municipalitySchema>;

export const instrumentSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string(),
  name: z.string(),
  category: instrumentCategorySchema,
  sortOrder: z.number().int(),
});
export type InstrumentDto = z.infer<typeof instrumentSchema>;

export const genreSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string(),
  name: z.string(),
  sortOrder: z.number().int(),
});
export type GenreDto = z.infer<typeof genreSchema>;

export const locationsQuerySchema = z.object({
  stateId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(3000).optional(),
});
export type LocationsQuery = z.infer<typeof locationsQuerySchema>;

export const locationsResponseSchema = z.object({
  states: z.array(stateSchema),
  municipalities: z.array(municipalitySchema),
});
export type LocationsResponse = z.infer<typeof locationsResponseSchema>;

export const catalogBootstrapResponseSchema = z.object({
  instruments: z.array(instrumentSchema),
  genres: z.array(genreSchema),
  states: z.array(stateSchema),
  municipalities: z.array(municipalitySchema),
});
export type CatalogBootstrapResponse = z.infer<typeof catalogBootstrapResponseSchema>;
