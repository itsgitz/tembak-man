import { parseHeroId } from '../../game/heroes.js';
import type { ScoreEntry, StageNumber, SubmitBody } from '../../scores/rules.js';

export type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

export interface ScoreStore {
  ensureSchema(): Promise<void>;
  top(): Promise<ScoreEntry[]>;
  add(entry: SubmitBody): Promise<number>;
  /** Rank of a stored run, or null when the run is not stored. */
  rankOf(runKey: string): Promise<number | null>;
  allowSend(client: string, now: number): Promise<boolean>;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS scores (
    id bigint generated always as identity primary key,
    run_key uuid not null unique,
    name text not null check (name ~ '^[A-Z]{3,8}$'),
    score integer not null check (score > 0),
    hero text not null,
    stage smallint not null,
    won boolean not null,
    created_at timestamptz not null default now()
  )`,
  `CREATE INDEX IF NOT EXISTS scores_rank_idx ON scores (score desc, created_at asc, id asc)`,
  `CREATE TABLE IF NOT EXISTS score_limits (
    bucket text primary key,
    sends integer not null,
    created_at timestamptz not null default now()
  )`,
];

const CONCURRENT_CREATE_CODES = new Set(['23505', '42P07', '42710']);

function errorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : '';
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return String(value ?? '');
}

/** Sends allowed in one 10-minute window: for one client, and for all clients together. */
export const WINDOW_MS = 10 * 60 * 1000;
export const CLIENT_SENDS = 5;
export const ALL_SENDS = 300;

export function createSqlStore(query: Query): ScoreStore {
  let schemaPromise: Promise<void> | null = null;

  async function runSchema(): Promise<void> {
    for (const statement of SCHEMA) {
      try {
        await query(statement, []);
      } catch (err) {
        if (!CONCURRENT_CREATE_CODES.has(errorCode(err))) throw err;
      }
    }
  }

  function ensureSchema(): Promise<void> {
    if (!schemaPromise) {
      schemaPromise = runSchema().catch((err) => {
        schemaPromise = null;
        throw err;
      });
    }
    return schemaPromise;
  }

  async function top(): Promise<ScoreEntry[]> {
    const rows = await query(
      `SELECT name, score, hero, stage, won, created_at
       FROM scores
       ORDER BY score DESC, created_at ASC, id ASC
       LIMIT 20`,
      [],
    );
    return rows.map((row, i) => ({
      rank: i + 1,
      name: String(row.name),
      score: Number(row.score),
      hero: parseHeroId(row.hero),
      stage: Number(row.stage) as StageNumber,
      won: Boolean(row.won),
      date: toIso(row.created_at),
    }));
  }

  async function add(entry: SubmitBody): Promise<number> {
    await query(
      `INSERT INTO scores (run_key, name, score, hero, stage, won)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (run_key) DO NOTHING`,
      [entry.runKey, entry.name, entry.score, entry.hero, entry.stage, entry.won],
    );
    return (await rankOf(entry.runKey)) ?? 1;
  }

  async function rankOf(runKey: string): Promise<number | null> {
    const rows = await query(
      `SELECT 1 + (
         SELECT COUNT(*)
         FROM scores b
         WHERE b.score > t.score
            OR (b.score = t.score AND (b.created_at < t.created_at
                OR (b.created_at = t.created_at AND b.id < t.id)))
       ) AS rank
       FROM scores t WHERE t.run_key = $1`,
      [runKey],
    );
    return rows.length > 0 ? Number(rows[0].rank) : null;
  }

  /** Counts one send in a bucket. One upsert locks the row, so parallel requests cannot pass the limit. */
  async function take(bucket: string, limit: number): Promise<boolean> {
    const rows = await query(
      `INSERT INTO score_limits AS l (bucket, sends) VALUES ($1, 1)
       ON CONFLICT (bucket) DO UPDATE SET sends = l.sends + 1 WHERE l.sends < $2::int
       RETURNING l.sends`,
      [bucket, limit],
    );
    return rows.length > 0;
  }

  async function allowSend(client: string, now: number): Promise<boolean> {
    await query(`DELETE FROM score_limits WHERE created_at < now() - interval '1 hour'`, []);
    const window = Math.floor(now / WINDOW_MS);
    // the client bucket comes first: a refused client never uses up the limit that all players share
    if (!(await take(`${client}:${window}`, CLIENT_SENDS))) return false;
    return take(`all:${window}`, ALL_SENDS);
  }

  return { ensureSchema, top, add, rankOf, allowSend };
}
