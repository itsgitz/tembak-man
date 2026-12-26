import { createHash, createHmac } from 'node:crypto';
import { isBlockedName, parseSubmit } from '../../scores/rules.js';
import type { ScoreStore } from './store.js';

export type { ScoreStore } from './store.js';

const GET_CACHE = 'public, max-age=0, s-maxage=15, stale-while-revalidate=60';
const NO_STORE = 'no-store';
const MAX_BODY_BYTES = 1024;

function json(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': cacheControl,
    },
  });
}

function safeCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && /^[A-Z0-9_-]{1,16}$/.test(code)) return code;
  return 'unknown';
}

function logFailure(op: 'GET' | 'POST', err: unknown): void {
  console.error(`scores ${op} unavailable`, safeCode(err));
}

/** HMAC key derived from DATABASE_URL with a fixed label. */
function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(`tembakman:score-client:${secret}`).digest();
}

/** Opaque client key: HMAC of the IP and UTC date, cut to 32 hex characters. */
export function clientKey(ip: string, secret: string, utcDate: string): string {
  return createHmac('sha256', deriveKey(secret))
    .update(`${ip}|${utcDate}`)
    .digest('hex')
    .slice(0, 32);
}

export async function handleGet(deps: { store: ScoreStore | null }): Promise<Response> {
  if (!deps.store) {
    console.error('scores GET unavailable', 'no-database');
    return json({ error: 'unavailable' }, 503, NO_STORE);
  }
  try {
    await deps.store.ensureSchema();
    const top = await deps.store.top();
    return json({ top }, 200, GET_CACHE);
  } catch (err) {
    logFailure('GET', err);
    return json({ error: 'unavailable' }, 503, NO_STORE);
  }
}

export async function handlePost(
  request: Request,
  deps: { store: ScoreStore | null; secret: string; clientIp: string; now?: () => number },
): Promise<Response> {
  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return json({ error: 'unsupported-media-type' }, 415, NO_STORE);
  }

  const lengthHeader = request.headers.get('content-length');
  if (lengthHeader && Number(lengthHeader) > MAX_BODY_BYTES) {
    return json({ error: 'too-large' }, 413, NO_STORE);
  }

  let text: string;
  try {
    text = await request.text();
  } catch {
    return json({ error: 'bad-request' }, 400, NO_STORE);
  }
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return json({ error: 'too-large' }, 413, NO_STORE);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json({ error: 'bad-request' }, 400, NO_STORE);
  }

  const parsed = parseSubmit(raw);
  if (!parsed.ok) return json({ error: parsed.error }, 400, NO_STORE);
  if (isBlockedName(parsed.value.name)) return json({ error: 'bad-name' }, 400, NO_STORE);

  if (!deps.store || !deps.secret) {
    console.error('scores POST unavailable', 'no-database');
    return json({ error: 'unavailable' }, 503, NO_STORE);
  }

  try {
    await deps.store.ensureSchema();
    // a retry after a lost answer: the run is stored already, so it costs no send
    const known = await deps.store.rankOf(parsed.value.runKey);
    if (known !== null) return json({ rank: known, top: await deps.store.top() }, 200, NO_STORE);

    const now = (deps.now ?? Date.now)();
    const date = new Date(now).toISOString().slice(0, 10);
    const key = clientKey(deps.clientIp, deps.secret, date);
    const allowed = await deps.store.allowSend(key, now);
    if (!allowed) return json({ error: 'too-many' }, 429, NO_STORE);
    const rank = await deps.store.add(parsed.value);
    const top = await deps.store.top();
    return json({ rank, top }, 200, NO_STORE);
  } catch (err) {
    logFailure('POST', err);
    return json({ error: 'unavailable' }, 503, NO_STORE);
  }
}
