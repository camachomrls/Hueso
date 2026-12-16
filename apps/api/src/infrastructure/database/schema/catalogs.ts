import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { instrumentCategoryEnum } from './enums.js';

export const states = pgTable('states', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 6 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  ianaTimezone: varchar('iana_timezone', { length: 64 }).notNull(),
  isPriority: boolean('is_priority').notNull().default(false),
});

export const municipalities = pgTable(
  'municipalities',
  {
    id: serial('id').primaryKey(),
    stateId: integer('state_id')
      .notNull()
      .references(() => states.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 140 }).notNull(),
    slug: varchar('slug', { length: 160 }).notNull(),
    searchAliases: text('search_aliases'),
    isPriority: boolean('is_priority').notNull().default(false),
  },
  (t) => [
    uniqueIndex('municipalities_state_slug_uq').on(t.stateId, t.slug),
    index('municipalities_state_priority_name_idx').on(t.stateId, t.isPriority, t.name),
  ],
);

export const instruments = pgTable(
  'instruments',
  {
    id: serial('id').primaryKey(),
    slug: varchar('slug', { length: 64 }).notNull().unique(),
    name: varchar('name', { length: 100 }).notNull().unique(),
    category: instrumentCategoryEnum('category').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('instruments_sort_order_idx').on(t.sortOrder, t.name)],
);

export const genres = pgTable(
  'genres',
  {
    id: serial('id').primaryKey(),
    slug: varchar('slug', { length: 64 }).notNull().unique(),
    name: varchar('name', { length: 100 }).notNull().unique(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('genres_sort_order_idx').on(t.sortOrder, t.name)],
);
