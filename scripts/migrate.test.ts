import { test, expect } from 'bun:test';
import { failureMessage, migrationUrl, shouldMigrate, sqlState } from './migrate.js';

test('only a production deploy applies migrations, or an explicit manual run', () => {
  expect(shouldMigrate({ VERCEL_ENV: 'production' })).toBe(true);
  expect(shouldMigrate({ MIGRATE: '1' })).toBe(true);
  expect(shouldMigrate({})).toBe(false);
  expect(shouldMigrate({ VERCEL_ENV: 'preview' })).toBe(false);
  expect(shouldMigrate({ VERCEL_ENV: 'development' })).toBe(false);
  expect(shouldMigrate({ MIGRATE: '0' })).toBe(false);
  expect(shouldMigrate({ MIGRATE: 'true' })).toBe(false);
});

test('only the direct connection is used, never the pooled one', () => {
  expect(migrationUrl({ DATABASE_URL_UNPOOLED: 'direct', DATABASE_URL: 'pooled' })).toBe('direct');
  expect(migrationUrl({ DATABASE_URL: 'pooled' })).toBeUndefined();
  expect(migrationUrl({})).toBeUndefined();
});

test('failure text prints only a SQLSTATE code and never a URL, host or password', () => {
  const secret = 'postgres://user:super-secret@db.example.com:5432/prod';
  const err = Object.assign(new Error(`connect failed for ${secret}`), { code: '28P01' });
  expect(sqlState(err)).toBe('28P01');
  expect(failureMessage(err)).toBe('Database migration failed (28P01).');
  const text = failureMessage(err);
  for (const part of [secret, 'super-secret', 'db.example.com', 'postgres://']) {
    expect(text).not.toContain(part);
  }
});

test('the SQLSTATE is found on the cause of a wrapped error', () => {
  expect(sqlState(Object.assign(new Error('Failed query'), { cause: { code: '42P07' } }))).toBe('42P07');
});

test('failure text omits a code that is not a SQLSTATE', () => {
  expect(sqlState({ code: 'ECONNREFUSED' })).toBe('');
  expect(sqlState({ code: 'secret-host' })).toBe('');
  expect(sqlState(new Error('raw message with postgres://secret'))).toBe('');
  expect(failureMessage(new Error('raw message with postgres://secret'))).toBe('Database migration failed.');
  expect(failureMessage(null)).toBe('Database migration failed.');
});
