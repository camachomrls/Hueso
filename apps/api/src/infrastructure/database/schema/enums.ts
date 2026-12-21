import { pgEnum } from 'drizzle-orm/pg-core';

export const planTierEnum = pgEnum('plan_tier_enum', ['FREE', 'PRO']);

export const proficiencyLevelEnum = pgEnum('proficiency_level_enum', [
  'BASIC',
  'INTERMEDIATE',
  'ADVANCED',
  'PRO',
]);

export const portfolioPlatformEnum = pgEnum('portfolio_platform_enum', [
  'YOUTUBE',
  'INSTAGRAM',
  'TIKTOK',
  'SPOTIFY',
  'SOUNDCLOUD',
  'OTHER',
  'FACEBOOK',
  'WEBSITE',
]);

export const blockedDateSourceEnum = pgEnum('blocked_date_source_enum', ['MANUAL', 'GIG_ACCEPTED']);

export const dressCodeEnum = pgEnum('dress_code_enum', [
  'CASUAL',
  'FORMAL',
  'GALA',
  'REGIONAL',
  'ALL_BLACK',
  'CUSTOM',
]);

export const priorityTierEnum = pgEnum('priority_tier_enum', ['FREE', 'BOOSTED', 'FEATURED']);

export const gigStatusEnum = pgEnum('gig_status_enum', ['OPEN', 'FILLED', 'CANCELLED', 'EXPIRED']);

export const applicationStatusEnum = pgEnum('application_status_enum', [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'REVOKED',
]);

export const directRequestStatusEnum = pgEnum('direct_request_status_enum', [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
]);

export const reviewSourceTypeEnum = pgEnum('review_source_type_enum', ['GIG', 'DIRECT_REQUEST']);

export const instrumentCategoryEnum = pgEnum('instrument_category_enum', [
  'PERCUSSION',
  'STRINGS',
  'WIND',
  'KEYS',
  'VOCALS',
]);
