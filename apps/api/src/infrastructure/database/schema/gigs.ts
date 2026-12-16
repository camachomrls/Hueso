import { desc, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { genres, instruments, municipalities } from './catalogs.js';
import { applicationStatusEnum, dressCodeEnum, gigStatusEnum, priorityTierEnum } from './enums.js';

export const gigs = pgTable(
  'gigs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizerUserId: uuid('organizer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    municipalityId: integer('municipality_id')
      .notNull()
      .references(() => municipalities.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 120 }).notNull(),
    zoneDetail: varchar('zone_detail', { length: 140 }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    estimatedPayMxn: integer('estimated_pay_mxn').notNull(),
    dressCode: dressCodeEnum('dress_code').notNull().default('CASUAL'),
    dressCodeNotes: varchar('dress_code_notes', { length: 160 }),
    slotsNeeded: smallint('slots_needed').notNull().default(1),
    isUrgent: boolean('is_urgent').notNull().default(false),
    priorityTier: priorityTierEnum('priority_tier').notNull().default('FREE'),
    boostExpiresAt: timestamp('boost_expires_at', { withTimezone: true }),
    status: gigStatusEnum('status').notNull().default('OPEN'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('gigs_feed_priority_idx').on(
      t.status,
      desc(t.isUrgent),
      desc(t.priorityTier),
      t.startsAt,
    ),
    index('gigs_municipality_status_starts_idx').on(t.municipalityId, t.status, t.startsAt),
    index('gigs_organizer_created_idx').on(t.organizerUserId, desc(t.createdAt)),
    check('gigs_ends_after_starts_chk', sql`${t.endsAt} > ${t.startsAt}`),
    check('gigs_estimated_pay_positive_chk', sql`${t.estimatedPayMxn} > 0`),
    check('gigs_slots_needed_positive_chk', sql`${t.slotsNeeded} >= 1`),
  ],
);

export const gigInstruments = pgTable(
  'gig_instruments',
  {
    gigId: uuid('gig_id')
      .notNull()
      .references(() => gigs.id, { onDelete: 'cascade' }),
    instrumentId: integer('instrument_id')
      .notNull()
      .references(() => instruments.id, { onDelete: 'restrict' }),
    isPrimary: boolean('is_primary').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.gigId, t.instrumentId] }),
    index('gig_instruments_instrument_gig_idx').on(t.instrumentId, t.gigId),
  ],
);

export const gigGenres = pgTable(
  'gig_genres',
  {
    gigId: uuid('gig_id')
      .notNull()
      .references(() => gigs.id, { onDelete: 'cascade' }),
    genreId: integer('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.gigId, t.genreId] }),
    index('gig_genres_genre_gig_idx').on(t.genreId, t.gigId),
  ],
);

export const gigApplications = pgTable(
  'gig_applications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gigId: uuid('gig_id')
      .notNull()
      .references(() => gigs.id, { onDelete: 'cascade' }),
    applicantUserId: uuid('applicant_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    matchedInstrumentId: integer('matched_instrument_id').references(() => instruments.id, {
      onDelete: 'set null',
    }),
    note: text('note'),
    status: applicationStatusEnum('status').notNull().default('PENDING'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('gig_applications_gig_applicant_uq').on(t.gigId, t.applicantUserId),
    index('gig_applications_gig_status_created_idx').on(t.gigId, t.status, t.createdAt),
    index('gig_applications_applicant_created_idx').on(t.applicantUserId, desc(t.createdAt)),
  ],
);
