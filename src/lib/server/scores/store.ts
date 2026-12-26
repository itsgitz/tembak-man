import { parseHeroId } from '../../game/heroes.js';
import type { ScoreEntry, StageNumber, SubmitBody } from '../../scores/rules.js';

export type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

export interface ScoreStore {
  ensureSchema(): Promise<void>;
  top(): Promise<ScoreEntry[]>;
  add(entry: SubmitBody): Promise<number>;
  allowSend(client: string): Promise<boolean>;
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
  `CREATE TABLE IF NOT EXISTS score_sends (
    client text not null,
    sent_at timestamptz not null default now()
  )`,
  `CREATE INDEX IF NOT EXISTS score_sends_client_idx ON score_sends (client, sent_at)`,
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

/** Sends allowed in 10 minutes: for one client, and for all clients together. */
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
    const rows = await query(
      `WITH target AS (SELECT id, score, created_at FROM scores WHERE run_key = $1)
       SELECT 1 + (
         SELECT COUNT(*)
         FROM scores b, target t
         WHERE b.score > t.score
            OR (b.score = t.score AND (b.created_at < t.created_at
                OR (b.created_at = t.created_at AND b.id < t.id)))
       ) AS rank`,
      [entry.runKey],
    );
    return Number(rows[0]?.rank ?? 1);
  }

  async function allowSend(client: string): Promise<boolean> {
    await query(`DELETE FROM score_sends WHERE sent_at < now() - interval '1 hour'`, []);
    // One statement checks both limits and records the send. A refused send is not recorded: it must not
    // use up the limit that all players share, or keep its own client blocked.
    const rows = await query(
      `INSERT INTO score_sends (client)
       SELECT $1::text
       WHERE (SELECT COUNT(*) FROM score_sends WHERE client = $1::text AND sent_at > now() - interval '10 minutes') < $2::int
         AND (SELECT COUNT(*) FROM score_sends WHERE sent_at > now() - interval '10 minutes') < $3::int
       RETURNING 1 AS ok`,
      [client, CLIENT_SENDS, ALL_SENDS],
    );
    return rows.length > 0;
  }

  return { ensureSchema, top, add, allowSend };
}
