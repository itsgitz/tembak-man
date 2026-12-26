import { test, expect } from 'bun:test';
import { createSqlStore, type Query } from './store.js';
import type { SubmitBody } from '../../scores/rules.js';

type Call = { text: string; params: unknown[] };

function recorder(handler: (text: string, params: unknown[], callIndex: number) => Promise<Record<string, unknown>[]> | Record<string, unknown>[]): { query: Query; calls: Call[] } {
  const calls: Call[] = [];
  const query: Query = async (text, params) => {
    const index = calls.length;
    calls.push({ text, params });
    return handler(text, params, index);
  };
  return { query, calls };
}

const calls: Call[] = [];

test('ensureSchema runs once and is memoised, including two concurrent calls', async () => {
  calls.length = 0;
  const query: Query = async (text, params) => {
    calls.push({ text, params });
    await Promise.resolve();
    return [];
  };
  const store = createSqlStore(query);
  await Promise.all([store.ensureSchema(), store.ensureSchema()]);
  await store.ensureSchema();
  expect(calls.length).toBe(4);
  expect(calls[0].text).toContain('CREATE TABLE IF NOT EXISTS scores');
  expect(calls[1].text).toContain('CREATE INDEX IF NOT EXISTS scores_rank_idx');
  expect(calls[2].text).toContain('CREATE TABLE IF NOT EXISTS score_sends');
  expect(calls[3].text).toContain('CREATE INDEX IF NOT EXISTS score_sends_client_idx');
});

test('ensureSchema retries after a failure', async () => {
  let attempts = 0;
  const query: Query = async () => {
    attempts++;
    if (attempts === 1) throw Object.assign(new Error('down'), { code: '08006' });
    return [];
  };
  const store = createSqlStore(query);
  await expect(store.ensureSchema()).rejects.toThrow('down');
  await store.ensureSchema();
  expect(attempts).toBe(5);
});

test('ensureSchema treats concurrent create errors as success and keeps running', async () => {
  for (const code of ['23505', '42P07', '42710']) {
    const seen: string[] = [];
    const query: Query = async (text) => {
      seen.push(text);
      if (seen.length === 1) throw Object.assign(new Error('duplicate'), { code });
      return [];
    };
    const store = createSqlStore(query);
    await expect(store.ensureSchema()).resolves.toBeUndefined();
    expect(seen.length).toBe(4);
  }
});

test('add passes values as separate parameters and returns the rank', async () => {
  const { query, calls: log } = recorder((text) => {
    if (text.startsWith('INSERT INTO scores')) return [];
    return [{ rank: 4 }];
  });
  const store = createSqlStore(query);
  const entry: SubmitBody = {
    runKey: '123e4567-e89b-42d3-a456-426614174000',
    name: 'BUDI',
    score: 1200,
    hero: 'caping',
    stage: 2,
    won: false,
  };
  expect(await store.add(entry)).toBe(4);
  const insert = log[0];
  expect(insert.params).toEqual([entry.runKey, entry.name, entry.score, entry.hero, entry.stage, entry.won]);
  expect(insert.text).toContain('$1');
  expect(insert.text).toContain('ON CONFLICT (run_key) DO NOTHING');
  for (const value of [entry.runKey, entry.name, String(entry.score), entry.hero]) {
    expect(insert.text).not.toContain(value);
  }
  expect(log[1].params).toEqual([entry.runKey]);
  expect(log[1].text).toContain('created_at < t.created_at');
  expect(log[1].text).toContain('b.id < t.id');
});

test('add is idempotent through the run_key conflict clause', async () => {
  const rows = new Map<string, { score: number; created_at: string; id: number }>();
  let nextId = 1;
  const query: Query = async (text, params) => {
    if (text.startsWith('INSERT INTO scores')) {
      const key = String(params[0]);
      if (!rows.has(key)) rows.set(key, { score: Number(params[2]), created_at: `2026-01-01T00:00:0${nextId}.000Z`, id: nextId++ });
      return [];
    }
    if (text.includes('WITH target')) {
      const target = rows.get(String(params[0]));
      if (!target) return [{ rank: 1 }];
      const better = [...rows.values()].filter((r) => r.score > target.score || (r.score === target.score && r.id < target.id));
      return [{ rank: better.length + 1 }];
    }
    return [];
  };
  const store = createSqlStore(query);
  const entry: SubmitBody = { runKey: '123e4567-e89b-42d3-a456-426614174000', name: 'BUDI', score: 500, hero: 'caping', stage: 1, won: false };
  expect(await store.add(entry)).toBe(1);
  expect(await store.add(entry)).toBe(1);
  expect(rows.size).toBe(1);
});

test('top maps rows with rank and dates and uses the tie order', async () => {
  const { query, calls: log } = recorder((text) => {
    if (!text.startsWith('SELECT name')) return [];
    return [
      { name: 'BUDI', score: 1200, hero: 'kurir', stage: 2, won: false, created_at: new Date('2026-01-02T03:04:05.000Z') },
      { name: 'SITI', score: 900, hero: 'pendekar', stage: 3, won: true, created_at: '2026-01-03T00:00:00.000Z' },
    ];
  });
  const store = createSqlStore(query);
  const top = await store.top();
  expect(top).toEqual([
    { rank: 1, name: 'BUDI', score: 1200, hero: 'kurir', stage: 2, won: false, date: '2026-01-02T03:04:05.000Z' },
    { rank: 2, name: 'SITI', score: 900, hero: 'pendekar', stage: 3, won: true, date: '2026-01-03T00:00:00.000Z' },
  ]);
  expect(log[0].text).toContain('ORDER BY score DESC, created_at ASC, id ASC');
  expect(log[0].text).toContain('LIMIT 20');
  expect(log[0].params).toEqual([]);
});

test('allowSend cleans old rows, inserts the key as a parameter and enforces both caps', async () => {
  let clientCount = 5;
  let globalCount = 300;
  const { query, calls: log } = recorder((text, params) => {
    if (text.startsWith('DELETE')) return [];
    if (text.startsWith('INSERT')) return [];
    if (text.includes('WHERE client = $1')) return [{ n: clientCount }];
    if (text.includes('sent_at > now()')) return [{ n: globalCount }];
    return [];
  });
  const store = createSqlStore(query);
  expect(await store.allowSend('a'.repeat(32))).toBe(true);
  expect(log[0].text).toContain("interval '1 hour'");
  expect(log[1].params).toEqual(['a'.repeat(32)]);
  expect(log[1].text).toBe('INSERT INTO score_sends (client) VALUES ($1)');
  expect(log[1].text).not.toContain('a'.repeat(32));
  expect(log[2].text).toContain("interval '10 minutes'");
  expect(log[3].params).toEqual([]);

  clientCount = 6;
  expect(await store.allowSend('a'.repeat(32))).toBe(false);
  clientCount = 5;
  globalCount = 301;
  expect(await store.allowSend('a'.repeat(32))).toBe(false);
  globalCount = 300;
  expect(await store.allowSend('a'.repeat(32))).toBe(true);
});
