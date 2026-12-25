import { test, expect } from 'bun:test';
import { createPlayer } from './entities/player.js';
import { createBoss } from './entities/boss.js';

test('player carries the hero render hint, default caping', () => {
  expect(createPlayer(0, 1, 'kurir').hero).toBe('kurir');
  expect(createPlayer(0, 1).hero).toBe('caping');
});

test('boss carries the boss kind render hint', () => {
  expect(createBoss(0, 1, 10, () => {}, 'kumbang').bossKind).toBe('kumbang');
});
