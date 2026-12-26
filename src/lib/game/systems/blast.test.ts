import { test, expect, describe } from 'bun:test';
import { distanceToHitbox, blastVictims } from './blast.js';
import type { Entity } from '../types.js';

function e(type: Entity['type'], x: number, y: number, w = 1, h = 1, alive = true): Entity {
  return { id: Math.random(), type, x, y, vx: 0, vy: 0, w, h, alive, mesh: null, update: () => {} };
}

describe('distanceToHitbox()', () => {
  test('a point inside the hitbox is at distance 0', () => {
    expect(distanceToHitbox(5, 5, e('enemy-soldier', 4, 4, 2, 2))).toBe(0);
  });

  test('distance is to the nearest edge, not the centre', () => {
    // hitbox x 4..6; the blast centre at x 0 is 4 units from its left edge
    expect(distanceToHitbox(0, 0, e('enemy-soldier', 4, -0.5, 2, 1))).toBe(4);
  });

  test('a diagonal distance uses both axes', () => {
    expect(distanceToHitbox(0, 0, e('enemy-soldier', 3, 4, 1, 1))).toBe(5);
  });
});

describe('blastVictims()', () => {
  test('returns live enemies whose hitbox is within the radius, by edge distance', () => {
    const near = e('enemy-soldier', 2, 0, 2, 1); // left edge at 2: inside 3
    const far = e('enemy-turret', 4.5, 0, 1, 1); // left edge at 4.5: outside 3
    const drone = e('enemy-drone', -1, 0, 1, 1);
    const boss = e('boss', 1, 1, 4, 3);
    const got = blastVictims([near, far, drone, boss], 0, 0, 3);
    expect(got).toContain(near);
    expect(got).toContain(drone);
    expect(got).toContain(boss);
    expect(got).not.toContain(far);
  });

  test('dead enemies, bullets, grenades and terrain are never victims', () => {
    const dead = e('enemy-soldier', 0, 0, 1, 1, false);
    const bullet = e('bullet-player', 0, 0, 0.4, 0.15);
    const grenade = e('grenade', 0, 0, 0.4, 0.4);
    const terrain = e('terrain', 0, 0, 5, 1);
    expect(blastVictims([dead, bullet, grenade, terrain], 0, 0, 3)).toEqual([]);
  });
});
