import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const scores = pgTable(
  'scores',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    runKey: uuid('run_key').notNull().unique('scores_run_key_key'),
    name: text('name').notNull(),
    score: integer('score').notNull(),
    hero: text('hero').notNull(),
    stage: smallint('stage').notNull(),
    won: boolean('won').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('scores_rank_idx').on(t.score.desc().nullsFirst(), t.createdAt.asc(), t.id.asc()),
    check('scores_name_check', sql`${t.name} ~ '^[A-Z]{3,8}$'`),
    check('scores_score_check', sql`${t.score} > 0`),
  ],
);

export const scoreLimits = pgTable('score_limits', {
  bucket: text('bucket').primaryKey(),
  sends: integer('sends').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
