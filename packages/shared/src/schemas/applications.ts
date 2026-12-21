import { z } from 'zod';
import {
  applicationDecisionSchema,
  applicationStatusSchema,
  dressCodeSchema,
  gigStatusSchema,
} from '../enums.js';
import { instrumentSchema, municipalitySchema, stateSchema } from './catalogs.js';
import { isoDateSchema, localTimeSchema, paginationQuerySchema, uuidSchema } from './common.js';
import { publicProfileSchema } from './profiles.js';

export const whatsappHandoffSchema = z.object({
  targetName: z.string(),
  phoneDigits: z.string(),
  url: z.string().url(),
});
export type WhatsappHandoffDto = z.infer<typeof whatsappHandoffSchema>;

export const createApplicationRequestSchema = z.object({
  matchedInstrumentId: z.number().int().positive().optional(),
  note: z
    .string()
    .trim()
    .max(500, { message: 'Tu nota no puede exceder 500 caracteres' })
    .optional(),
});
export type CreateApplicationRequest = z.infer<typeof createApplicationRequestSchema>;

export const applicationDecisionRequestSchema = z.object({
  decision: applicationDecisionSchema,
});
export type ApplicationDecisionRequest = z.infer<typeof applicationDecisionRequestSchema>;

export const revokeApplicationRequestSchema = z.object({
  reopenGig: z.boolean().default(true),
});
export type RevokeApplicationRequest = z.infer<typeof revokeApplicationRequestSchema>;

export const listApplicationsQuerySchema = paginationQuerySchema.extend({
  status: applicationStatusSchema.optional(),
});
export type ListApplicationsQuery = z.infer<typeof listApplicationsQuerySchema>;

export const applicationGigSummarySchema = z.object({
  id: uuidSchema,
  title: z.string(),
  municipality: municipalitySchema,
  state: stateSchema,
  startsAt: z.string(),
  endsAt: z.string(),
  eventDate: isoDateSchema,
  startTime: localTimeSchema,
  endTime: localTimeSchema,
  estimatedPayMxn: z.number().int(),
  dressCode: dressCodeSchema,
  isUrgent: z.boolean(),
  status: gigStatusSchema,
  organizerUserId: uuidSchema,
  organizerDisplayName: z.string(),
});
export type ApplicationGigSummaryDto = z.infer<typeof applicationGigSummarySchema>;

export const myApplicationSchema = z.object({
  id: uuidSchema,
  gigId: uuidSchema,
  status: applicationStatusSchema,
  matchedInstrument: instrumentSchema.nullable(),
  note: z.string().nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
  gig: applicationGigSummarySchema,
  whatsappHandoff: whatsappHandoffSchema.nullable(),
  whatsappHandoffUrl: z.string().url().nullable(),
  canReview: z.boolean(),
  hasReviewed: z.boolean(),
});
export type MyApplicationDto = z.infer<typeof myApplicationSchema>;

export const organizerApplicationSchema = z.object({
  id: uuidSchema,
  gigId: uuidSchema,
  status: applicationStatusSchema,
  matchedInstrument: instrumentSchema.nullable(),
  instrumentMatch: z.boolean(),
  note: z.string().nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
  applicantProfile: publicProfileSchema,
  whatsappHandoff: whatsappHandoffSchema.nullable(),
  canReview: z.boolean(),
  hasReviewed: z.boolean(),
});
export type OrganizerApplicationDto = z.infer<typeof organizerApplicationSchema>;
