import { z } from 'zod';
import { reviewSourceTypeSchema, reviewTagSchema } from '../enums.js';
import { isoDateSchema, uuidSchema } from './common.js';

export const reputationStatsSchema = z.object({
  averageRating: z.number().min(1).max(5).nullable(),
  reviewsCount: z.number().int().min(0),
});
export type ReputationStatsDto = z.infer<typeof reputationStatsSchema>;

export const createReviewRequestSchema = z
  .object({
    sourceType: reviewSourceTypeSchema,
    gigId: uuidSchema.optional(),
    directRequestId: uuidSchema.optional(),
    revieweeId: uuidSchema,
    rating: z
      .number()
      .int({ message: 'La calificación debe ser un número entero del 1 al 5' })
      .min(1, { message: 'La calificación mínima es 1 estrella' })
      .max(5, { message: 'La calificación máxima es 5 estrellas' }),
    tags: z
      .array(reviewTagSchema)
      .max(3, { message: 'Puedes elegir hasta 3 etiquetas' })
      .default([]),
    comment: z
      .string()
      .trim()
      .max(500, { message: 'El comentario no puede exceder 500 caracteres' })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.sourceType === 'GIG') {
      if (!data.gigId || data.directRequestId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gigId'],
          message: 'Para reseñar un hueso debes enviar gigId sin directRequestId.',
        });
      }
    } else if (!data.directRequestId || data.gigId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['directRequestId'],
        message: 'Para reseñar una solicitud directa debes enviar directRequestId sin gigId.',
      });
    }

    if (new Set(data.tags).size !== data.tags.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tags'],
        message: 'No puedes repetir etiquetas en la misma reseña.',
      });
    }
  });
export type CreateReviewRequest = z.infer<typeof createReviewRequestSchema>;

export const reviewAuthorSummarySchema = z.object({
  userId: uuidSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
});
export type ReviewAuthorSummaryDto = z.infer<typeof reviewAuthorSummarySchema>;

export const reviewItemSchema = z.object({
  id: uuidSchema,
  sourceType: reviewSourceTypeSchema,
  gigId: uuidSchema.nullable(),
  directRequestId: uuidSchema.nullable(),
  rating: z.number().int().min(1).max(5),
  tags: z.array(reviewTagSchema),
  comment: z.string().nullable(),
  contextLabel: z.string(),
  createdAt: z.string(),
  reviewer: reviewAuthorSummarySchema,
  reviewee: reviewAuthorSummarySchema,
});
export type ReviewItemDto = z.infer<typeof reviewItemSchema>;

export const createReviewResponseSchema = z.object({
  review: reviewItemSchema,
  revieweeStats: reputationStatsSchema,
});
export type CreateReviewResponseDto = z.infer<typeof createReviewResponseSchema>;

export const listMusicianReviewsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
export type ListMusicianReviewsQuery = z.infer<typeof listMusicianReviewsQuerySchema>;

export const musicianReviewsResponseSchema = z.object({
  averageRating: z.number().nullable(),
  reviewsCount: z.number().int().min(0),
  reviews: z.array(reviewItemSchema),
});
export type MusicianReviewsResponseDto = z.infer<typeof musicianReviewsResponseSchema>;

export const pendingReviewItemSchema = z.object({
  sourceType: reviewSourceTypeSchema,
  gigId: uuidSchema.nullable(),
  directRequestId: uuidSchema.nullable(),
  reviewee: reviewAuthorSummarySchema,
  title: z.string(),
  instrumentName: z.string().nullable(),
  eventDate: isoDateSchema,
});
export type PendingReviewItemDto = z.infer<typeof pendingReviewItemSchema>;

export const pendingReviewsResponseSchema = z.object({
  data: z.array(pendingReviewItemSchema),
});
export type PendingReviewsResponseDto = z.infer<typeof pendingReviewsResponseSchema>;

export const myReviewsResponseSchema = z.object({
  averageRating: z.number().nullable(),
  reviewsCount: z.number().int().min(0),
  received: z.array(reviewItemSchema),
  given: z.array(reviewItemSchema),
});
export type MyReviewsResponseDto = z.infer<typeof myReviewsResponseSchema>;
