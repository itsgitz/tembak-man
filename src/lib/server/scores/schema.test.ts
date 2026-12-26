import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import * as schema from './schema.js';

const file = (path: string) => readFileSync(new URL(`../../../../drizzle/${path}`, import.meta.url), 'utf8');

const journal = JSON.parse(file('meta/_journal.json')) as {
  entries: { idx: number; tag: string }[];
};

test('the schema matches the latest migration snapshot, so a schema change needs a new migration', async () => {
  const last = journal.entries[journal.entries.length - 1];
  expect(last).toBeDefined();
  const snapshotName = `${String(last.idx).padStart(4, '0')}_snapshot.json`;
  const prev = JSON.parse(file(`meta/${snapshotName}`));
  const cur = generateDrizzleJson(schema as Record<string, unknown>);
  expect(await generateMigration(prev, cur)).toEqual([]);
});

test('the first migration guards every create and drops nothing', () => {
  const first = file('0000_init.sql');
  expect(first).toContain('CREATE TABLE IF NOT EXISTS "scores"');
  expect(first).toContain('CREATE TABLE IF NOT EXISTS "score_limits"');
  expect(first).toMatch(/IF to_regclass\('public\.scores_rank_idx'\) IS NULL THEN\s+CREATE INDEX "scores_rank_idx"/);
  expect(first).not.toMatch(/\bDROP\b/i);
  expect(first).toContain('CONSTRAINT "scores_run_key_key" UNIQUE("run_key")');
  expect(first).toContain('CONSTRAINT "scores_name_check"');
  expect(first).toContain('CONSTRAINT "scores_score_check"');
  expect(first).toContain('GENERATED ALWAYS AS IDENTITY');
});
