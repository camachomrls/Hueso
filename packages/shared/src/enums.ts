import { z } from 'zod';

export const GIG_STATUSES = ['OPEN', 'FILLED', 'CANCELLED', 'EXPIRED'] as const;
export type GigStatus = (typeof GIG_STATUSES)[number];
export const gigStatusSchema = z.enum(GIG_STATUSES);

export const APPLICATION_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'REVOKED',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);

export const APPLICATION_DECISIONS = ['ACCEPT', 'REJECT'] as const;
export type ApplicationDecision = (typeof APPLICATION_DECISIONS)[number];
export const applicationDecisionSchema = z.enum(APPLICATION_DECISIONS);

export const DRESS_CODES = ['CASUAL', 'FORMAL', 'GALA', 'REGIONAL', 'ALL_BLACK', 'CUSTOM'] as const;
export type DressCode = (typeof DRESS_CODES)[number];
export const dressCodeSchema = z.enum(DRESS_CODES);

export const PROFICIENCY_LEVELS = ['BASIC', 'INTERMEDIATE', 'ADVANCED', 'PRO'] as const;
export type ProficiencyLevel = (typeof PROFICIENCY_LEVELS)[number];
export const proficiencyLevelSchema = z.enum(PROFICIENCY_LEVELS);

export const PORTFOLIO_PLATFORMS = [
  'YOUTUBE',
  'INSTAGRAM',
  'TIKTOK',
  'SPOTIFY',
  'SOUNDCLOUD',
  'OTHER',
] as const;
export type PortfolioPlatform = (typeof PORTFOLIO_PLATFORMS)[number];
export const portfolioPlatformSchema = z.enum(PORTFOLIO_PLATFORMS);

export const BLOCKED_DATE_SOURCES = ['MANUAL', 'GIG_ACCEPTED'] as const;
export type BlockedDateSource = (typeof BLOCKED_DATE_SOURCES)[number];
export const blockedDateSourceSchema = z.enum(BLOCKED_DATE_SOURCES);

export const PRIORITY_TIERS = ['FREE', 'BOOSTED', 'FEATURED'] as const;
export type PriorityTier = (typeof PRIORITY_TIERS)[number];
export const priorityTierSchema = z.enum(PRIORITY_TIERS);

export const PLAN_TIERS = ['FREE', 'PRO'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];
export const planTierSchema = z.enum(PLAN_TIERS);

export const INSTRUMENT_CATEGORIES = ['PERCUSSION', 'STRINGS', 'WIND', 'KEYS', 'VOCALS'] as const;
export type InstrumentCategory = (typeof INSTRUMENT_CATEGORIES)[number];
export const instrumentCategorySchema = z.enum(INSTRUMENT_CATEGORIES);

export const GIG_STATUS_LABELS: Record<GigStatus, string> = {
  OPEN: 'Disponible',
  FILLED: 'Cubierto',
  CANCELLED: 'Cancelado',
  EXPIRED: 'Vencido',
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  PENDING: 'Pendiente',
  ACCEPTED: 'Aceptada',
  REJECTED: 'Rechazada',
  WITHDRAWN: 'Retirada',
  REVOKED: 'Baja / Cancelada',
};

export const DRESS_CODE_LABELS: Record<DressCode, string> = {
  CASUAL: 'Casual',
  FORMAL: 'Formal / Traje',
  GALA: 'Etiqueta / Gala',
  REGIONAL: 'Regional / Guayabera',
  ALL_BLACK: 'Todo negro',
  CUSTOM: 'Otro (ver notas)',
};

export const PROFICIENCY_LEVEL_LABELS: Record<ProficiencyLevel, string> = {
  BASIC: 'Básico',
  INTERMEDIATE: 'Intermedio',
  ADVANCED: 'Avanzado',
  PRO: 'Profesional',
};

export const PORTFOLIO_PLATFORM_LABELS: Record<PortfolioPlatform, string> = {
  YOUTUBE: 'YouTube',
  INSTAGRAM: 'Instagram',
  TIKTOK: 'TikTok',
  SPOTIFY: 'Spotify',
  SOUNDCLOUD: 'SoundCloud',
  OTHER: 'Otro enlace',
};
