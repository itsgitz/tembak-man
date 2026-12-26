import { test, expect } from 'bun:test';
import { handleGet, handlePost, clientKey, type ScoreStore } from './handler.js';
import type { ScoreEntry, SubmitBody } from '../../scores/rules.js';

const RUN = '123e4567-e89b-42d3-a456-426614174000';
const VALID: SubmitBody = { runKey: RUN, name: 'BUDI', score: 12000, hero: 'caping', stage: 2, won: false };
const ENTRY: ScoreEntry = {
  rank: 1,
  name: 'BUDI',
  score: 12000,
  hero: 'caping',
  stage: 2,
  won: false,
  date: '2026-01-01T00:00:00.000Z',
};

function makeStore(overrides: Partial<ScoreStore> = {}) {
  const calls = {
    ensureSchema: 0,
    top: 0,
    add: [] as SubmitBody[],
    allowSend: [] as string[],
  };
  const store: ScoreStore = {
    async ensureSchema() { calls.ensureSchema++; },
    async top() { calls.top++; return [ENTRY]; },
    async add(entry) { calls.add.push(entry); return 1; },
    async rankOf(runKey) { return calls.add.some((e) => e.runKey === runKey) ? 1 : null; },
    async allowSend(client) { calls.allowSend.push(client); return true; },
    ...overrides,
  };
  return { store, calls };
}

function postRequest(body: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }): Request {
  return new Request('http://localhost/api/scores', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function captureErrors<T>(fn: () => Promise<T>): Promise<{ result: T; logs: string[] }> {
  const original = console.error;
  const logs: string[] = [];
  console.error = (...args: unknown[]) => { logs.push(args.map(String).join(' ')); };
  return fn().then(
    (result) => { console.error = original; return { result, logs }; },
    (err) => { console.error = original; throw err; },
  );
}

test('clientKey is a stable 32 hex HMAC that changes with the UTC date and hides the IP', () => {
  const a = clientKey('203.0.113.7', 'secret', '2026-01-01');
  const b = clientKey('203.0.113.7', 'secret', '2026-01-01');
  const c = clientKey('203.0.113.7', 'secret', '2026-01-02');
  const d = clientKey('203.0.113.8', 'secret', '2026-01-01');
  expect(a).toMatch(/^[0-9a-f]{32}$/);
  expect(a).toBe(b);
  expect(a).not.toBe(c);
  expect(a).not.toBe(d);
  expect(a).not.toContain('203.0.113.7');
});

test('GET returns the top list with the shared cache header', async () => {
  const { store } = makeStore();
  const res = await handleGet({ store });
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('application/json');
  expect(res.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=15, stale-while-revalidate=60');
  expect(await res.json()).toEqual({ top: [ENTRY] });
});

test('GET without a database or with a store failure returns 503 no-store and logs only fixed text and code', async () => {
  const missing = await captureErrors(() => handleGet({ store: null }));
  expect(missing.result.status).toBe(503);
  expect(missing.result.headers.get('cache-control')).toBe('no-store');
  expect(await missing.result.json()).toEqual({ error: 'unavailable' });
  expect(missing.logs.join(' ')).toBe('scores GET unavailable no-database');

  const secret = 'super-secret-url';
  const ip = '203.0.113.7';
  const failing: ScoreStore = {
    async rankOf() { return null; },
    async ensureSchema() {},
    async top() { throw Object.assign(new Error(`password ${secret} from ${ip}`), { code: 'XX000' }); },
    async add() { return 1; },
    async allowSend() { return true; },
  };
  const failed = await captureErrors(() => handleGet({ store: failing }));
  expect(failed.result.status).toBe(503);
  expect(failed.result.headers.get('cache-control')).toBe('no-store');
  const text = await failed.result.text();
  expect(text).not.toContain(secret);
  expect(text).not.toContain(ip);
  expect(failed.logs.join(' ')).toBe('scores GET unavailable XX000');
  expect(failed.logs.join(' ')).not.toContain(secret);
  expect(failed.logs.join(' ')).not.toContain(ip);
});

test('POST checks the content type first and returns 415', async () => {
  const { store, calls } = makeStore();
  const res = await handlePost(postRequest(VALID, { 'content-type': 'text/plain' }), {
    store, secret: 's', clientIp: '1.2.3.4',
  });
  expect(res.status).toBe(415);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(calls.allowSend.length).toBe(0);
  const missing = await handlePost(new Request('http://localhost/api/scores', { method: 'POST', body: '{}' }), {
    store, secret: 's', clientIp: '1.2.3.4',
  });
  expect(missing.status).toBe(415);
});

test('POST accepts application/json with parameters', async () => {
  const { store } = makeStore();
  const res = await handlePost(postRequest(VALID, { 'content-type': 'application/json; charset=utf-8' }), {
    store, secret: 's', clientIp: '1.2.3.4',
  });
  expect(res.status).toBe(200);
});

test('POST body limit counts real bytes, not only the header', async () => {
  const { store, calls } = makeStore();
  const big = JSON.stringify({ ...VALID, pad: 'x'.repeat(1100) });
  const req = new Request('http://localhost/api/scores', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': '10' },
    body: big,
  });
  const res = await handlePost(req, { store, secret: 's', clientIp: '1.2.3.4' });
  expect(res.status).toBe(413);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(calls.ensureSchema).toBe(0);

  const bigHeader = await handlePost(postRequest(VALID, { 'content-type': 'application/json', 'content-length': '5000' }), {
    store, secret: 's', clientIp: '1.2.3.4',
  });
  expect(bigHeader.status).toBe(413);
});

test('POST rejects bad JSON, bad names and bad scores with no-store 400', async () => {
  const { store, calls } = makeStore();
  const deps = { store, secret: 's', clientIp: '1.2.3.4' };

  const malformed = await handlePost(postRequest('{'), deps);
  expect(malformed.status).toBe(400);
  expect(malformed.headers.get('cache-control')).toBe('no-store');
  expect(await malformed.json()).toEqual({ error: 'bad-request' });

  const shortName = await handlePost(postRequest({ ...VALID, name: 'ab' }), deps);
  expect(shortName.status).toBe(400);
  expect(await shortName.json()).toEqual({ error: 'bad-name' });

  const blocked = await handlePost(postRequest({ ...VALID, name: 'kontol' }), deps);
  expect(blocked.status).toBe(400);
  expect(await blocked.json()).toEqual({ error: 'bad-name' });

  const impossible = await handlePost(postRequest({ ...VALID, score: 999999 }), deps);
  expect(impossible.status).toBe(400);
  expect(await impossible.json()).toEqual({ error: 'bad-score' });

  expect(calls.ensureSchema).toBe(0);
  expect(calls.add.length).toBe(0);
});

test('POST rate limit returns 429 and does not add the score', async () => {
  const { store, calls } = makeStore({ async allowSend() { return false; } });
  const res = await handlePost(postRequest(VALID), { store, secret: 's', clientIp: '1.2.3.4' });
  expect(res.status).toBe(429);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(await res.json()).toEqual({ error: 'too-many' });
  expect(calls.add.length).toBe(0);
});

test('POST stores the score, returns rank and top, and a retry is idempotent', async () => {
  const rows = new Map<string, SubmitBody>();
  const { store, calls } = makeStore({
    async add(entry) {
      calls.add.push(entry);
      if (!rows.has(entry.runKey)) rows.set(entry.runKey, entry);
      return 7;
    },
    async rankOf(runKey) { return rows.has(runKey) ? 7 : null; },
  });
  const deps = { store, secret: 'super-secret', clientIp: '203.0.113.7' };
  const first = await handlePost(postRequest(VALID), deps);
  expect(first.status).toBe(200);
  expect(first.headers.get('cache-control')).toBe('no-store');
  expect(await first.json()).toEqual({ rank: 7, top: [ENTRY] });
  expect(calls.add.length).toBe(1);
  expect(calls.add[0]).toEqual(VALID);
  expect(calls.allowSend.length).toBe(1);
  expect(calls.allowSend[0]).toMatch(/^[0-9a-f]{32}$/);
  expect(calls.allowSend[0]).not.toContain('203.0.113.7');
  expect(calls.allowSend[0]).not.toContain('super-secret');

  const second = await handlePost(postRequest(VALID), deps);
  expect(second.status).toBe(200);
  expect(await second.json()).toEqual({ rank: 7, top: [ENTRY] });
  expect(rows.size).toBe(1);
});

test('POST passes the opaque client key with the UTC date, not the raw IP or secret', async () => {
  const seen: string[] = [];
  let now = Date.UTC(2026, 0, 1, 23, 59, 0);
  const { store } = makeStore({ async allowSend(client) { seen.push(client); return true; } });
  const deps = { store, secret: 'super-secret', clientIp: '203.0.113.7', now: () => now };
  await handlePost(postRequest(VALID), deps);
  now = Date.UTC(2026, 0, 2, 0, 1, 0);
  await handlePost(postRequest({ ...VALID, runKey: RUN.replace('123e', '223e') }), deps);
  expect(seen.length).toBe(2);
  expect(seen[0]).toBe(clientKey('203.0.113.7', 'super-secret', '2026-01-01'));
  expect(seen[1]).toBe(clientKey('203.0.113.7', 'super-secret', '2026-01-02'));
  for (const key of seen) {
    expect(key).not.toContain('super-secret');
    expect(key).not.toContain('203.0.113.7');
  }
});

test('POST returns 503 for a missing database or a store failure, with no secret, IP or message in logs or body', async () => {
  const secret = 'super-secret-url';
  const ip = '203.0.113.7';
  const missing = await captureErrors(() => handlePost(postRequest(VALID), { store: null, secret, clientIp: ip }));
  expect(missing.result.status).toBe(503);
  expect(missing.result.headers.get('cache-control')).toBe('no-store');
  expect(await missing.result.text()).toBe('{"error":"unavailable"}');
  expect(missing.logs.join(' ')).toBe('scores POST unavailable no-database');

  const failing: ScoreStore = {
    async rankOf() { return null; },
    async ensureSchema() { throw Object.assign(new Error(`url ${secret} ip ${ip}`), { code: '08006' }); },
    async top() { return []; },
    async add() { return 1; },
    async allowSend() { return true; },
  };
  const failed = await captureErrors(() => handlePost(postRequest(VALID), { store: failing, secret, clientIp: ip }));
  expect(failed.result.status).toBe(503);
  expect(failed.result.headers.get('cache-control')).toBe('no-store');
  const text = await failed.result.text();
  expect(text).toBe('{"error":"unavailable"}');
  expect(failed.logs.length).toBe(1);
  expect(failed.logs[0]).toBe('scores POST unavailable 08006');
  expect(failed.logs[0]).not.toContain(secret);
  expect(failed.logs[0]).not.toContain(ip);
  expect(failed.logs[0]).not.toContain('url');
});

test('a retry of a stored run costs no send and works at the limit', async () => {
  let allowed = true;
  const { store, calls } = makeStore();
  store.allowSend = async (client) => { calls.allowSend.push(client); return allowed; };
  const deps = { store, secret: 'secret', clientIp: '203.0.113.7' };
  expect((await handlePost(postRequest(VALID), deps)).status).toBe(200);
  allowed = false;
  const retry = await handlePost(postRequest(VALID), deps);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual({ rank: 1, top: [ENTRY] });
  expect(calls.allowSend).toHaveLength(1);
  expect(calls.add).toHaveLength(1);
});
