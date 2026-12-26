// Browser client for the scores API. Never throws.
import { HERO_IDS, type HeroId } from '../game/heroes.js';
import { TOP_COUNT, normalizeName, type ScoreEntry, type StageNumber, type SubmitBody } from './rules.js';

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export type ScoreError = 'offline' | 'unavailable' | 'too-many' | 'bad-name' | 'bad-score';

export type TopResult =
  | { ok: true; top: ScoreEntry[] }
  | { ok: false; error: 'offline' | 'unavailable' };

export type SendResult =
  | { ok: true; rank: number; top: ScoreEntry[] }
  | { ok: false; error: ScoreError };

export interface NameStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const NAME_STORAGE_KEY = 'tembakMan:name';
const TIMEOUT_MS = 8000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isEntry(v: unknown): v is ScoreEntry {
  if (!isRecord(v)) return false;
  if (typeof v.rank !== 'number' || !Number.isInteger(v.rank) || v.rank <= 0) return false;
  if (typeof v.name !== 'string' || !/^[A-Z]{3,8}$/.test(v.name)) return false;
  if (typeof v.score !== 'number' || !Number.isInteger(v.score) || v.score <= 0) return false;
  if (typeof v.hero !== 'string' || !(HERO_IDS as readonly string[]).includes(v.hero)) return false;
  if (v.stage !== 1 && v.stage !== 2 && v.stage !== 3) return false;
  if (typeof v.won !== 'boolean') return false;
  if (typeof v.date !== 'string') return false;
  return true;
}

function parseTop(v: unknown): ScoreEntry[] | null {
  if (!Array.isArray(v) || v.length > TOP_COUNT) return null;
  if (!v.every(isEntry)) return null;
  return v as ScoreEntry[];
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function errorField(text: string): string {
  const body = parseJson(text);
  return isRecord(body) && typeof body.error === 'string' ? body.error : '';
}

async function request(
  fetchFn: FetchFn,
  url: string,
  init: RequestInit,
  timeoutMs = TIMEOUT_MS,
): Promise<{ res: Response; text: string } | 'offline'> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('timeout'));
    }, timeoutMs);
  });
  try {
    const res = await Promise.race([fetchFn(url, { ...init, signal: controller.signal }), timeout]);
    const text = await Promise.race([res.text(), timeout]);
    return { res, text };
  } catch {
    return 'offline';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function fetchTop(fetchFn: FetchFn = fetch, timeoutMs = TIMEOUT_MS): Promise<TopResult> {
  const got = await request(fetchFn, '/api/scores', { method: 'GET', headers: { accept: 'application/json' } }, timeoutMs);
  if (got === 'offline') return { ok: false, error: 'offline' };
  if (!got.res.ok) return { ok: false, error: 'unavailable' };
  const body = parseJson(got.text);
  const top = isRecord(body) ? parseTop(body.top) : null;
  if (!top) return { ok: false, error: 'unavailable' };
  return { ok: true, top };
}

export async function sendScore(fetchFn: FetchFn, body: SubmitBody, timeoutMs = TIMEOUT_MS): Promise<SendResult> {
  const got = await request(fetchFn, '/api/scores', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  }, timeoutMs);
  if (got === 'offline') return { ok: false, error: 'offline' };
  const { res, text } = got;
  if (res.ok) {
    const parsed = parseJson(text);
    if (!isRecord(parsed)) return { ok: false, error: 'unavailable' };
    const top = parseTop(parsed.top);
    if (typeof parsed.rank !== 'number' || !Number.isInteger(parsed.rank) || parsed.rank <= 0 || !top) {
      return { ok: false, error: 'unavailable' };
    }
    return { ok: true, rank: parsed.rank, top };
  }
  if (res.status === 429) return { ok: false, error: 'too-many' };
  if (res.status === 400) {
    const code = errorField(text);
    if (code === 'bad-name') return { ok: false, error: 'bad-name' };
    return { ok: false, error: 'bad-score' };
  }
  if (res.status === 413 || res.status === 415) return { ok: false, error: 'bad-score' };
  return { ok: false, error: 'unavailable' };
}

export function readStoredName(storage: NameStorage | undefined): string | null {
  try {
    return normalizeName(storage?.getItem(NAME_STORAGE_KEY) ?? null);
  } catch {
    return null;
  }
}

export function writeStoredName(storage: NameStorage | undefined, name: string): void {
  try {
    const normalized = normalizeName(name);
    if (normalized) storage?.setItem(NAME_STORAGE_KEY, normalized);
  } catch {
    /* private mode or full quota: the name lasts for this page only */
  }
}

/** A UUID v4 run key, with a fallback for contexts without randomUUID. */
export function randomRunKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    try {
      return c.randomUUID();
    } catch {
      /* insecure context */
    }
  }
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type { HeroId, StageNumber };
