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

export const DIRECT_REQUEST_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED'] as const;
export type DirectRequestStatus = (typeof DIRECT_REQUEST_STATUSES)[number];
export const directRequestStatusSchema = z.enum(DIRECT_REQUEST_STATUSES);

export const CALENDAR_DAY_STATUSES = ['AVAILABLE', 'PARTIAL', 'BUSY'] as const;
export type CalendarDayStatus = (typeof CALENDAR_DAY_STATUSES)[number];
export const calendarDayStatusSchema = z.enum(CALENDAR_DAY_STATUSES);

export const CALENDAR_BUSY_REASONS = [
  'BLOCKED',
  'CONFIRMED_GIG',
  'CONFIRMED_DIRECT',
  'WEEKLY_OFF',
] as const;
export type CalendarBusyReason = (typeof CALENDAR_BUSY_REASONS)[number];
export const calendarBusyReasonSchema = z.enum(CALENDAR_BUSY_REASONS);

export const REVIEW_SOURCE_TYPES = ['GIG', 'DIRECT_REQUEST'] as const;
export type ReviewSourceType = (typeof REVIEW_SOURCE_TYPES)[number];
export const reviewSourceTypeSchema = z.enum(REVIEW_SOURCE_TYPES);

export const REVIEW_TAGS = [
  'PUNTUAL',
  'BUEN_NIVEL',
  'BUENA_ACTITUD',
  'REPERTORIO_SOLIDO',
  'PAGO_CUMPLIDO',
  'BUENA_ORGANIZACION',
] as const;
export type ReviewTag = (typeof REVIEW_TAGS)[number];
export const reviewTagSchema = z.enum(REVIEW_TAGS);

export const MUSICIAN_SORT_OPTIONS = ['recent', 'rating'] as const;
export type MusicianSortOption = (typeof MUSICIAN_SORT_OPTIONS)[number];
export const musicianSortSchema = z.enum(MUSICIAN_SORT_OPTIONS);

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
  'INSTAGRAM',
  'YOUTUBE',
  'TIKTOK',
  'SPOTIFY',
  'FACEBOOK',
  'WEBSITE',
  'SOUNDCLOUD',
  'OTHER',
] as const;
export type PortfolioPlatform = (typeof PORTFOLIO_PLATFORMS)[number];
export const portfolioPlatformSchema = z.enum(PORTFOLIO_PLATFORMS);

export const EXPERIENCE_LEVEL_QUERY_VALUES = [
  'BEGINNER',
  'BASIC',
  'INTERMEDIATE',
  'ADVANCED',
  'PRO',
  'PROFESSIONAL',
] as const;
export type ExperienceLevelQueryValue = (typeof EXPERIENCE_LEVEL_QUERY_VALUES)[number];
export const experienceLevelQuerySchema = z.enum(EXPERIENCE_LEVEL_QUERY_VALUES);

export function normalizeProficiencyLevel(value: ExperienceLevelQueryValue): ProficiencyLevel {
  if (value === 'BEGINNER') {
    return 'BASIC';
  }
  if (value === 'PROFESSIONAL') {
    return 'PRO';
  }
  return value;
}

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

export const DIRECT_REQUEST_STATUS_LABELS: Record<DirectRequestStatus, string> = {
  PENDING: 'Pendiente',
  ACCEPTED: 'Aceptada',
  REJECTED: 'Rechazada',
  CANCELLED: 'Cancelada',
};

export const REVIEW_TAG_LABELS: Record<ReviewTag, string> = {
  PUNTUAL: 'Puntual',
  BUEN_NIVEL: 'Buen nivel',
  BUENA_ACTITUD: 'Buena actitud',
  REPERTORIO_SOLIDO: 'Repertorio sólido',
  PAGO_CUMPLIDO: 'Pago cumplido',
  BUENA_ORGANIZACION: 'Buena organización',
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
  BASIC: 'Principiante',
  INTERMEDIATE: 'Intermedio',
  ADVANCED: 'Avanzado',
  PRO: 'Profesional',
};

export const PORTFOLIO_PLATFORM_LABELS: Record<PortfolioPlatform, string> = {
  INSTAGRAM: 'Instagram',
  YOUTUBE: 'YouTube',
  TIKTOK: 'TikTok',
  SPOTIFY: 'Spotify',
  FACEBOOK: 'Facebook',
  WEBSITE: 'Sitio web',
  SOUNDCLOUD: 'SoundCloud',
  OTHER: 'Otro enlace',
};
