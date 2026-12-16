import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { municipalities, states } from './catalogs.js';

export const localSponsors = pgTable(
  'local_sponsors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessName: varchar('business_name', { length: 140 }).notNull(),
    category: varchar('category', { length: 60 }).notNull(),
    stateId: integer('state_id')
      .notNull()
      .references(() => states.id, { onDelete: 'restrict' }),
    municipalityId: integer('municipality_id').references(() => municipalities.id, {
      onDelete: 'set null',
    }),
    whatsappUrl: text('whatsapp_url').notNull(),
    imageUrl: text('image_url'),
    activeUntil: timestamp('active_until', { withTimezone: true }),
    impressionsCount: integer('impressions_count').notNull().default(0),
    clicksCount: integer('clicks_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('local_sponsors_active_geo_idx').on(
      t.isActive,
      t.stateId,
      t.municipalityId,
      t.activeUntil,
    ),
    check('local_sponsors_impressions_non_negative_chk', sql`${t.impressionsCount} >= 0`),
    check('local_sponsors_clicks_non_negative_chk', sql`${t.clicksCount} >= 0`),
  ],
);
