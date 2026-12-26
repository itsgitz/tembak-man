import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

/** Session advisory lock key shared by every deploy that applies the score migrations. */
export const MIGRATION_LOCK = 738328223;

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
    connect_timeout: 15,
    onnotice: () => {},
    connection: {
      statement_timeout: 60_000,
      lock_timeout: 10_000,
    },
  });
  let locked = false;
  try {
    await sql`SELECT pg_advisory_lock(${MIGRATION_LOCK}::bigint)`;
    locked = true;
    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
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
  process.exit(await main(process.env));
}
