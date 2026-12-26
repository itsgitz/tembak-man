import { test, expect } from 'bun:test';
import { shieldBlocks } from './shield.js';
import { createShieldSoldier } from '../entities/shield-soldier.js';
import type { Entity } from '../types.js';

/** A shield soldier that already looks right (in the game the first tick turns him to the hero). */
function lookingRight(x: number, y: number) {
  const s = createShieldSoldier(x, y);
  s.facingRight = true;
  s.awake = true;
  return s;
}

const b = (vx: number, vy = 0, extra: Partial<Entity> = {}) =>
  ({ id: 1, type: 'bullet-player', x: 0, y: 0, vx, vy, w: 0.4, h: 0.15, alive: true, mesh: null, update() {}, ...extra }) as Entity;

test('non-shield enemies are never blocked', () => {
  const soldier = { type: 'enemy-soldier', facingRight: true, shieldUp: true } as unknown as Entity;
  expect(shieldBlocks(soldier, b(-8))).toBe(false);
});

test('shield up is needed; down lets bullets through', () => {
  const s = lookingRight(0, 1);
  s.shieldUp = false;
  expect(shieldBlocks(s, b(-8))).toBe(false);
});

test('rockets and fast vertical bullets pass', () => {
  const s = lookingRight(0, 1);
  expect(shieldBlocks(s, b(-8, 0, { blast: { radius: 3, damage: 60 } as never }))).toBe(false);
  expect(shieldBlocks(s, b(-2, 9))).toBe(false);
});
