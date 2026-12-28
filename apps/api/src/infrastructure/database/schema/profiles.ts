import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { genres, instruments, municipalities } from './catalogs.js';
import {
  blockedDateSourceEnum,
  planTierEnum,
  portfolioPlatformEnum,
  proficiencyLevelEnum,
} from './enums.js';
import { gigs } from './gigs.js';

export const musicianProfiles = pgTable(
  'musician_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: varchar('display_name', { length: 120 }).notNull(),
    avatarUrl: text('avatar_url'),
    bannerUrl: text('banner_url'),
    municipalityId: integer('municipality_id').references(() => municipalities.id, {
      onDelete: 'set null',
    }),
    bio: text('bio'),
    yearsExperience: smallint('years_experience').notNull().default(0),
    whatsappPhone: varchar('whatsapp_phone', { length: 20 }),
    ownsInstrument: boolean('owns_instrument').notNull().default(true),
    ownsTransportation: boolean('owns_transportation').notNull().default(false),
    isVerified: boolean('is_verified').notNull().default(false),
    planTier: planTierEnum('plan_tier').notNull().default('FREE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('musician_profiles_municipality_idx').on(t.municipalityId),
    check('musician_profiles_years_experience_chk', sql`${t.yearsExperience} >= 0`),
    check(
      'musician_profiles_bio_length_chk',
      sql`${t.bio} IS NULL OR char_length(${t.bio}) <= 600`,
    ),
  ],
);

export const profileInstruments = pgTable(
  'profile_instruments',
  {
    profileId: uuid('profile_id')
      .notNull()
      .references(() => musicianProfiles.id, { onDelete: 'cascade' }),
    instrumentId: integer('instrument_id')
      .notNull()
      .references(() => instruments.id, { onDelete: 'restrict' }),
    proficiencyLevel: proficiencyLevelEnum('proficiency_level').notNull().default('INTERMEDIATE'),
    isPrimary: boolean('is_primary').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.instrumentId] }),
    uniqueIndex('profile_instruments_one_primary_uq')
      .on(t.profileId)
      .where(sql`${t.isPrimary} = true`),
    index('profile_instruments_instrument_idx').on(t.instrumentId),
  ],
);

export const profileGenres = pgTable(
  'profile_genres',
  {
    profileId: uuid('profile_id')
      .notNull()
      .references(() => musicianProfiles.id, { onDelete: 'cascade' }),
    genreId: integer('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.genreId] }),
    index('profile_genres_genre_idx').on(t.genreId),
  ],
);

export const profilePortfolioLinks = pgTable(
  'profile_portfolio_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => musicianProfiles.id, { onDelete: 'cascade' }),
    platform: portfolioPlatformEnum('platform').notNull(),
    label: varchar('label', { length: 60 }).notNull(),
    url: text('url').notNull(),
    sortOrder: smallint('sort_order').notNull().default(0),
  },
  (t) => [
    index('profile_portfolio_links_profile_sort_idx').on(t.profileId, t.sortOrder),
    check('profile_portfolio_links_sort_order_chk', sql`${t.sortOrder} >= 0`),
  ],
);

export const profileWeeklyAvailability = pgTable(
  'profile_weekly_availability',
  {
    profileId: uuid('profile_id')
      .notNull()
      .references(() => musicianProfiles.id, { onDelete: 'cascade' }),
    dayOfWeek: smallint('day_of_week').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    isAvailable: boolean('is_available').notNull().default(true),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.dayOfWeek] }),
    check('profile_weekly_availability_day_chk', sql`${t.dayOfWeek} BETWEEN 1 AND 7`),
    check('profile_weekly_availability_end_after_start_chk', sql`${t.endTime} > ${t.startTime}`),
  ],
);

export const profileBlockedDates = pgTable(
  'profile_blocked_dates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => musicianProfiles.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    source: blockedDateSourceEnum('source').notNull().default('MANUAL'),
    gigId: uuid('gig_id').references(() => gigs.id, { onDelete: 'cascade' }),
    reason: varchar('reason', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('profile_blocked_dates_range_idx').on(t.profileId, t.startsAt, t.endsAt),
    uniqueIndex('profile_blocked_dates_profile_gig_uq')
      .on(t.profileId, t.gigId)
      .where(sql`${t.gigId} IS NOT NULL`),
    check('profile_blocked_dates_ends_after_starts_chk', sql`${t.endsAt} > ${t.startsAt}`),
    check(
      'profile_blocked_dates_source_gig_consistency_chk',
      sql`(${t.source} = 'GIG_ACCEPTED') = (${t.gigId} IS NOT NULL)`,
    ),
  ],
);
