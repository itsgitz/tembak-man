import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

/** Session advisory lock key shared by every deploy that applies the score migrations. */
export const MIGRATION_LOCK = 738328223;

const MIGRATIONS = fileURLToPath(new URL('../drizzle', import.meta.url));
/** How long a deploy waits for another deploy that migrates now. */
const LOCK_WAIT_MS = 120_000;
/** The whole run ends after this time, also when the network stops answering. */
const RUN_LIMIT_MS = 240_000;

export type Env = Record<string, string | undefined>;

/** Only a production deploy migrates. MIGRATE=1 is for a deliberate manual run. */
export function shouldMigrate(env: Env): boolean {
  return env.VERCEL_ENV === 'production' || env.MIGRATE === '1';
}

/** Only the direct connection works: a pooled one can lose the session lock or leave it behind. */
export function migrationUrl(env: Env): string | undefined {
  return env.DATABASE_URL_UNPOOLED || undefined;
}

/** Only a SQLSTATE code is safe to print. Error messages can contain the connection string. */
export function sqlState(err: unknown): string {
  // drizzle wraps the database error, so the code can be on the cause
  const e = err as { code?: unknown; cause?: { code?: unknown } | null } | null;
  for (const code of [e?.code, e?.cause?.code]) {
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
  return '';
}

export function failureMessage(err: unknown): string {
  const code = sqlState(err);
  return code ? `Database migration failed (${code}).` : 'Database migration failed.';
}

async function applyMigrations(url: string): Promise<void> {
  const sql = postgres(url, {
    max: 1,
    connect_timeout: 30,
    onnotice: () => {},
    connection: {
      statement_timeout: 60_000,
      lock_timeout: 10_000,
    },
  });
  let locked = false;
  try {
    // poll: lock_timeout would end one long wait after 10 s
    const giveUp = Date.now() + LOCK_WAIT_MS;
    while (!locked) {
      const [row] = await sql`SELECT pg_try_advisory_lock(${MIGRATION_LOCK}::bigint) AS ok`;
      locked = row.ok === true;
      if (locked) break;
      if (Date.now() > giveUp) throw Object.assign(new Error('lock wait'), { code: '55P03' });
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await migrate(drizzle(sql), { migrationsFolder: MIGRATIONS });
  } finally {
    if (locked) {
      try {
        await sql`SELECT pg_advisory_unlock(${MIGRATION_LOCK}::bigint)`;
      } catch {
        /* closing the session releases the lock too */
      }
    }
    try {
      await sql.end({ timeout: 5 });
    } catch {
      /* nothing else to clean up */
    }
  }
}

export async function main(env: Env): Promise<number> {
  if (!shouldMigrate(env)) {
    console.log('Database migrations skipped: not a production deploy.');
    return 0;
  }
  const url = migrationUrl(env);
  if (!url) {
    console.error('Database migration failed: DATABASE_URL_UNPOOLED is not set.');
    return 1;
  }
  try {
    await applyMigrations(url);
    console.log('Database migrations applied.');
    return 0;
  } catch (err) {
    console.error(failureMessage(err));
    return 1;
  }
}

if (import.meta.main) {
  setTimeout(() => {
    console.error('Database migration failed: it took too long.');
    process.exit(1);
  }, RUN_LIMIT_MS).unref();
  process.exit(await main(process.env));
}
