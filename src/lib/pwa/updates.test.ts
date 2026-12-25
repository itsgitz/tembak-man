import { test, expect } from 'bun:test';
import { isUpdateReady, shouldCheckForUpdate, UPDATE_CHECK_GAP_MS } from './updates';

// Fake registration: only `waiting` matters to the rules.
const reg = (waiting: unknown) => ({ waiting });

test('no registration is not an update', () => {
  expect(isUpdateReady(null, true)).toBe(false);
  expect(isUpdateReady(undefined, true)).toBe(false);
});

test('waiting worker with an old controller is an update (already waiting at load)', () => {
  expect(isUpdateReady(reg({ state: 'installed' }), true)).toBe(true);
});

test('waiting worker without a controller is a first install, no banner', () => {
  expect(isUpdateReady(reg({ state: 'installed' }), false)).toBe(false);
});

test('no waiting worker is not an update, even with a controller', () => {
  expect(isUpdateReady(reg(null), true)).toBe(false);
});

test('found later: updatefound then statechange to installed sees the new waiting worker', () => {
  const r = reg(null);
  expect(isUpdateReady(r, true)).toBe(false);
  // the browser sets reg.waiting when the installing worker reaches 'installed'
  (r as { waiting: unknown }).waiting = { state: 'installed' };
  expect(isUpdateReady(r, true)).toBe(true);
});

test('first check always runs', () => {
  expect(shouldCheckForUpdate(null, 1_000)).toBe(true);
});

test('throttle: blocks a second check inside 10 minutes', () => {
  const t0 = 5_000_000;
  expect(shouldCheckForUpdate(t0, t0 + UPDATE_CHECK_GAP_MS - 1)).toBe(false);
});

test('throttle: allows a check at exactly 10 minutes', () => {
  const t0 = 5_000_000;
  expect(shouldCheckForUpdate(t0, t0 + UPDATE_CHECK_GAP_MS)).toBe(true);
});

test('gap is 10 minutes', () => {
  expect(UPDATE_CHECK_GAP_MS).toBe(600_000);
});
