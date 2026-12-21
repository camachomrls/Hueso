import { desc, sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { genres, instruments, municipalities } from './catalogs.js';
import { directRequestStatusEnum, dressCodeEnum } from './enums.js';

export const directRequests = pgTable(
  'direct_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    musicianId: uuid('musician_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    municipalityId: integer('municipality_id')
      .notNull()
      .references(() => municipalities.id, { onDelete: 'restrict' }),
    zoneDetail: varchar('zone_detail', { length: 140 }),
    instrumentId: integer('instrument_id')
      .notNull()
      .references(() => instruments.id, { onDelete: 'restrict' }),
    genreId: integer('genre_id').references(() => genres.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 120 }).notNull(),
    eventDate: varchar('event_date', { length: 10 }).notNull(),
    startTime: varchar('start_time', { length: 5 }).notNull(),
    endTime: varchar('end_time', { length: 5 }).notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    offeredPayMxn: integer('offered_pay_mxn').notNull(),
    dressCode: dressCodeEnum('dress_code').notNull().default('CASUAL'),
    dressCodeNotes: varchar('dress_code_notes', { length: 160 }),
    notes: text('notes'),
    responseNote: text('response_note'),
    status: directRequestStatusEnum('status').notNull().default('PENDING'),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('direct_requests_musician_status_starts_idx').on(t.musicianId, t.status, t.startsAt),
    index('direct_requests_requester_status_created_idx').on(
      t.requesterId,
      t.status,
      desc(t.createdAt),
    ),
    check('direct_requests_no_self_chk', sql`${t.requesterId} <> ${t.musicianId}`),
    check('direct_requests_ends_after_starts_chk', sql`${t.endsAt} > ${t.startsAt}`),
    check('direct_requests_offered_pay_positive_chk', sql`${t.offeredPayMxn} > 0`),
  ],
);
