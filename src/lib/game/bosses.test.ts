import { test, expect } from 'bun:test';
import { BOSS_KINDS, TANK_BOSS_KINDS, FLYING_BOSS_KINDS, DEFAULT_BOSS, BOSS_NAMES, isFlyingBoss } from './bosses.js';

test('boss kinds have names and a valid default', () => {
  expect(BOSS_KINDS).toContain(DEFAULT_BOSS);
  expect(DEFAULT_BOSS).toBe('truk');
  for (const k of BOSS_KINDS) expect(BOSS_NAMES[k]).toBe(BOSS_NAMES[k].toUpperCase());
  expect(BOSS_KINDS).toEqual([...TANK_BOSS_KINDS, ...FLYING_BOSS_KINDS]);
  expect(TANK_BOSS_KINDS).toEqual(['komodo', 'truk', 'kumbang']);
  expect(FLYING_BOSS_KINDS).toEqual(['capung']);
  expect(BOSS_NAMES.capung).toBe('CAPUNG');
  expect(isFlyingBoss('capung')).toBe(true);
  for (const k of TANK_BOSS_KINDS) expect(isFlyingBoss(k)).toBe(false);
});

import { pickBossKind } from './bosses.js';
import { stage1 } from './stages/stage-1.js';
import { stage2 } from './stages/stage-2.js';

test('pickBossKind uses the injected random to choose from the stage list', () => {
  const kinds = ['komodo', 'kumbang'] as const;
  expect(pickBossKind(kinds, () => 0)).toBe('komodo');
  expect(pickBossKind(kinds, () => 0.49)).toBe('komodo');
  expect(pickBossKind(kinds, () => 0.5)).toBe('kumbang');
  expect(pickBossKind(kinds, () => 0.999)).toBe('kumbang');
});

test('pickBossKind returns the only boss of a one-boss list, whatever the random', () => {
  for (const r of [0, 0.3, 0.9999]) expect(pickBossKind(['truk'], () => r)).toBe('truk');
});

test('pickBossKind clamps a random value of 1 to the last entry', () => {
  expect(pickBossKind(['komodo', 'kumbang'], () => 1)).toBe('kumbang');
});

test('stage 1 has komodo and kumbang, stage 2 has truk', () => {
  expect(stage1.bosses).toEqual(['komodo', 'kumbang']);
  expect(stage2.bosses).toEqual(['truk']);
});
