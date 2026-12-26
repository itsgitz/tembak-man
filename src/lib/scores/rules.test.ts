import { test, expect } from 'bun:test';
import {
  NAME_MIN,
  NAME_MAX,
  TOP_COUNT,
  normalizeName,
  isBlockedName,
  maxScoreFor, minScoreFor,
  isPossibleScore,
  parseSubmit,
} from './rules.js';

const RUN = '123e4567-e89b-42d3-a456-426614174000';

test('name constants', () => {
  expect([NAME_MIN, NAME_MAX, TOP_COUNT]).toEqual([3, 8, 20]);
});

test('normalizeName trims, upper-cases and checks 3 to 8 ASCII letters', () => {
  expect(normalizeName('  budi ')).toBe('BUDI');
  expect(normalizeName('Anggit')).toBe('ANGGIT');
  expect(normalizeName('ab')).toBeNull();
  expect(normalizeName('abcdefghi')).toBeNull();
  expect(normalizeName('BUDI 1')).toBeNull();
  expect(normalizeName('BÜDI')).toBeNull();
  expect(normalizeName(null)).toBeNull();
  expect(normalizeName(123)).toBeNull();
  expect(normalizeName(['BUDI'])).toBeNull();
});

test('ordinary names pass the block list, including names with short words inside', () => {
  for (const name of ['BUDI', 'SITI', 'ANGGIT', 'KONTRA', 'ASSYIFA', 'DICKY']) {
    expect(isBlockedName(name)).toBe(false);
  }
});

test('offensive names are blocked, whole for short words and inside long words', () => {
  expect(isBlockedName('ASS')).toBe(true);
  expect(isBlockedName('DICK')).toBe(true);
  expect(isBlockedName('KONTOL')).toBe(true);
  expect(isBlockedName('BANGSAT')).toBe(true);
  expect(isBlockedName('XXKONTOL')).toBe(true);
});

test('maxScoreFor stage 1 matches the independent hand sum', () => {
  // Stage 1: 7 soldiers x 100 x 2 knife = 1400
  // 1 turret x 200 x 2 = 400
  // 2 shield x 300 x 2 = 12000
  // 2 drones x 150 = 300
  // 2 throwers x 200 x 2 = 800
  // prisoners: 3 x 300 = 900, plus one 1000 point reward = 1900
  // mid-boss 2000, boss 5000. A stage 1 run that ended has no clear bonus.
  expect(maxScoreFor(1, false)).toBe(1400 + 400 + 1200 + 300 + 800 + 1900 + 2000 + 5000);
  expect(maxScoreFor(1, false)).toBe(13000);
});

test('maxScoreFor adds the clear bonus for cleared stages and the won last stage', () => {
  expect(maxScoreFor(2, false)).toBeGreaterThan(maxScoreFor(1, false));
  expect(maxScoreFor(3, false)).toBeGreaterThan(maxScoreFor(2, false));
  expect(maxScoreFor(3, true)).toBe(maxScoreFor(3, false) + 3000);
});

test('isPossibleScore checks integer, positive, multiple of 50, maximum and won stage', () => {
  expect(isPossibleScore(50, 1, false)).toBe(true);
  expect(isPossibleScore(13000, 1, false)).toBe(true);
  expect(isPossibleScore(13050, 1, false)).toBe(false);
  expect(isPossibleScore(0, 1, false)).toBe(false);
  expect(isPossibleScore(-50, 1, false)).toBe(false);
  expect(isPossibleScore(25, 1, false)).toBe(false);
  expect(isPossibleScore(100.5, 1, false)).toBe(false);
  expect(isPossibleScore(100, 1, true)).toBe(false);
  expect(isPossibleScore(maxScoreFor(3, true), 3, true)).toBe(true);
  expect(isPossibleScore(maxScoreFor(3, true) + 50, 3, true)).toBe(false);
});

test('parseSubmit accepts a valid body, normalizes the name and ignores extra keys', () => {
  const result = parseSubmit({
    runKey: RUN,
    name: ' budi ',
    score: 12000,
    hero: 'caping',
    stage: 2,
    won: false,
    extra: { nested: true },
  });
  expect(result).toEqual({
    ok: true,
    value: { runKey: RUN, name: 'BUDI', score: 12000, hero: 'caping', stage: 2, won: false },
  });
});

test('parseSubmit returns bad-name for bad names', () => {
  expect(parseSubmit({ runKey: RUN, name: 'ab', score: 50, hero: 'caping', stage: 1, won: false })).toEqual({ ok: false, error: 'bad-name' });
  expect(parseSubmit({ runKey: RUN, name: 42, score: 50, hero: 'caping', stage: 1, won: false })).toEqual({ ok: false, error: 'bad-name' });
});

test('parseSubmit returns bad-score for impossible or odd scores', () => {
  for (const score of [0, -50, 25, 13050, NaN, Infinity, '100', null]) {
    expect(parseSubmit({ runKey: RUN, name: 'BUDI', score, hero: 'caping', stage: 1, won: false })).toEqual({ ok: false, error: 'bad-score' });
  }
  expect(parseSubmit({ runKey: RUN, name: 'BUDI', score: 100, hero: 'caping', stage: 1, won: true })).toEqual({ ok: false, error: 'bad-score' });
  expect(parseSubmit({ runKey: RUN, name: 'BUDI', score: 1e30, hero: 'caping', stage: 3, won: true })).toEqual({ ok: false, error: 'bad-score' });
});

test('parseSubmit returns bad-request for odd bodies, bad run keys, hero, stage or won', () => {
  for (const body of [null, undefined, [], 'x', 3, true]) {
    expect(parseSubmit(body)).toEqual({ ok: false, error: 'bad-request' });
  }
  const base = { runKey: RUN, name: 'BUDI', score: 50, hero: 'caping', stage: 1, won: false };
  expect(parseSubmit({ ...base, runKey: 'not-a-uuid' })).toEqual({ ok: false, error: 'bad-request' });
  expect(parseSubmit({ ...base, runKey: 123 })).toEqual({ ok: false, error: 'bad-request' });
  expect(parseSubmit({ ...base, hero: 'nobody' })).toEqual({ ok: false, error: 'bad-request' });
  expect(parseSubmit({ ...base, stage: 4 })).toEqual({ ok: false, error: 'bad-request' });
  expect(parseSubmit({ ...base, won: 'no' })).toEqual({ ok: false, error: 'bad-request' });
});

test('score limits per stage: exact values for the current stages', () => {
  expect([maxScoreFor(1, false), maxScoreFor(2, false), maxScoreFor(3, false), maxScoreFor(3, true)]).toEqual([13000, 30250, 50650, 53650]);
  expect([minScoreFor(1, false), minScoreFor(2, false), minScoreFor(3, false), minScoreFor(3, true)]).toEqual([0, 8000, 16000, 24000]);
  expect(isPossibleScore(50, 3, true)).toBe(false);
  expect(isPossibleScore(24000, 3, true)).toBe(true);
  expect(isPossibleScore(7950, 2, false)).toBe(false);
  expect(isPossibleScore(100, 1, false)).toBe(true);
});
