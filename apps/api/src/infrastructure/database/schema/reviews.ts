import { desc, sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { directRequests } from './direct-requests.js';
import { reviewSourceTypeEnum } from './enums.js';
import { gigs } from './gigs.js';

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceType: reviewSourceTypeEnum('source_type').notNull(),
    gigId: uuid('gig_id').references(() => gigs.id, { onDelete: 'cascade' }),
    directRequestId: uuid('direct_request_id').references(() => directRequests.id, {
      onDelete: 'cascade',
    }),
    reviewerId: uuid('reviewer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    revieweeId: uuid('reviewee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('reviews_reviewer_reviewee_gig_uq')
      .on(t.reviewerId, t.revieweeId, t.gigId)
      .where(sql`${t.gigId} IS NOT NULL`),
    uniqueIndex('reviews_reviewer_reviewee_direct_uq')
      .on(t.reviewerId, t.revieweeId, t.directRequestId)
      .where(sql`${t.directRequestId} IS NOT NULL`),
    index('reviews_reviewee_created_idx').on(t.revieweeId, desc(t.createdAt)),
    index('reviews_reviewer_created_idx').on(t.reviewerId, desc(t.createdAt)),
    check('reviews_no_self_chk', sql`${t.reviewerId} <> ${t.revieweeId}`),
    check('reviews_rating_range_chk', sql`${t.rating} >= 1 AND ${t.rating} <= 5`),
    check(
      'reviews_comment_length_chk',
      sql`${t.comment} IS NULL OR char_length(${t.comment}) <= 500`,
    ),
    check(
      'reviews_source_xor_chk',
      sql`(${t.sourceType} = 'GIG' AND ${t.gigId} IS NOT NULL AND ${t.directRequestId} IS NULL) OR (${t.sourceType} = 'DIRECT_REQUEST' AND ${t.directRequestId} IS NOT NULL AND ${t.gigId} IS NULL)`,
    ),
  ],
);
