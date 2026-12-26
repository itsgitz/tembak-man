import { test, expect } from 'bun:test';
import { fetchTop, sendScore, readStoredName, writeStoredName, randomRunKey } from './client.js';
import type { ScoreEntry, SubmitBody } from './rules.js';

const RUN = '123e4567-e89b-42d3-a456-426614174000';
const body: SubmitBody = { runKey: RUN, name: 'BUDI', score: 1200, hero: 'caping', stage: 2, won: false };
const entry: ScoreEntry = {
  rank: 1,
  name: 'BUDI',
  score: 1200,
  hero: 'caping',
  stage: 2,
  won: false,
  date: '2026-01-01T00:00:00.000Z',
};

function respond(status: number, payload: unknown): () => Promise<Response> {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return async () => new Response(text, { status, headers: { 'content-type': 'application/json' } });
}

test('fetchTop returns the list for a valid response', async () => {
  expect(await fetchTop(respond(200, { top: [entry] }))).toEqual({ ok: true, top: [entry] });
  expect(await fetchTop(respond(200, { top: [] }))).toEqual({ ok: true, top: [] });
});

test('fetchTop reports offline on a network error and unavailable on server errors', async () => {
  expect(await fetchTop(async () => { throw new Error('no network'); })).toEqual({ ok: false, error: 'offline' });
  expect(await fetchTop(respond(503, { error: 'unavailable' }))).toEqual({ ok: false, error: 'unavailable' });
});

test('fetchTop rejects bad response shapes', async () => {
  expect(await fetchTop(respond(200, 'not json'))).toEqual({ ok: false, error: 'unavailable' });
  expect(await fetchTop(respond(200, { top: [{ ...entry, hero: 'nobody' }] }))).toEqual({ ok: false, error: 'unavailable' });
  expect(await fetchTop(respond(200, { top: Array.from({ length: 21 }, () => entry) }))).toEqual({ ok: false, error: 'unavailable' });
});

test('fetchTop times out as offline and aborts the request', async () => {
  let signal: AbortSignal | undefined;
  const never = (_url: string, init?: RequestInit) => {
    signal = init?.signal ?? undefined;
    return new Promise<Response>(() => {});
  };
  expect(await fetchTop(never, 10)).toEqual({ ok: false, error: 'offline' });
  expect(signal?.aborted).toBe(true);
});

test('sendScore returns rank and top on success', async () => {
  expect(await sendScore(respond(200, { rank: 1, top: [entry] }), body)).toEqual({ ok: true, rank: 1, top: [entry] });
});

test('sendScore maps each server status to a tagged error', async () => {
  expect(await sendScore(respond(400, { error: 'bad-name' }), body)).toEqual({ ok: false, error: 'bad-name' });
  expect(await sendScore(respond(400, { error: 'bad-score' }), body)).toEqual({ ok: false, error: 'bad-score' });
  expect(await sendScore(respond(400, { error: 'bad-request' }), body)).toEqual({ ok: false, error: 'bad-score' });
  expect(await sendScore(respond(429, { error: 'too-many' }), body)).toEqual({ ok: false, error: 'too-many' });
  expect(await sendScore(respond(503, { error: 'unavailable' }), body)).toEqual({ ok: false, error: 'unavailable' });
  expect(await sendScore(respond(500, {}), body)).toEqual({ ok: false, error: 'unavailable' });
});

test('sendScore rejects bad shapes and reports offline on network failure or timeout', async () => {
  expect(await sendScore(respond(200, { rank: 1, top: [] }), body)).toEqual({ ok: true, rank: 1, top: [] });
  expect(await sendScore(respond(200, { rank: 1 }), body)).toEqual({ ok: false, error: 'unavailable' });
  expect(await sendScore(respond(200, 'oops'), body)).toEqual({ ok: false, error: 'unavailable' });
  expect(await sendScore(async () => { throw new Error('down'); }, body)).toEqual({ ok: false, error: 'offline' });
  expect(await sendScore(() => new Promise<Response>(() => {}), body, 10)).toEqual({ ok: false, error: 'offline' });
});

test('stored name reads, normalizes and ignores a throwing store', () => {
  const map = new Map<string, string>();
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
  writeStoredName(storage, ' budi ');
  expect(map.get('tembakMan:name')).toBe('BUDI');
  expect(readStoredName(storage)).toBe('BUDI');
  map.set('tembakMan:name', 'bad name');
  expect(readStoredName(storage)).toBeNull();
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  expect(readStoredName(broken)).toBeNull();
  expect(() => writeStoredName(broken, 'BUDI')).not.toThrow();
});

test('randomRunKey is a UUID v4', () => {
  expect(randomRunKey()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
