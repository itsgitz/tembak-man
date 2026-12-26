import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { neon } from '@neondatabase/serverless';
import { createSqlStore, type Query } from '$lib/server/scores/store.js';
import { handleGet, handlePost, type ScoreStore } from '$lib/server/scores/handler.js';

export const prerender = false;

let store: ScoreStore | undefined;

function getStore(): ScoreStore | null {
  const url = env.DATABASE_URL;
  if (!url) return null;
  if (!store) {
    const sql = neon(url);
    const query: Query = (text, params) => sql.query(text, params) as Promise<Record<string, unknown>[]>;
    store = createSqlStore(query);
  }
  return store;
}

export const GET: RequestHandler = async () => {
  return handleGet({ store: getStore() });
};

export const POST: RequestHandler = async (event) => {
  let clientIp = 'unknown';
  try {
    clientIp = event.getClientAddress() || clientIp;
  } catch {
    /* shared unknown key */
  }
  return handlePost(event.request, {
    store: getStore(),
    secret: env.DATABASE_URL ?? '',
    clientIp,
  });
};
