import { test, expect, describe } from 'bun:test';
import { knifeVictims, KNIFE_RANGE, KNIFE_MS, KNIFE_COOLDOWN_MS, KNIFE_POINTS_FACTOR } from './knife.js';
import type { Entity } from '../types.js';

function ent(type: Entity['type'], x: number, y: number, w = 1, h = 2, extra: Partial<Entity> = {}): Entity {
  return { id: Math.random(), type, x, y, vx: 0, vy: 0, w, h, alive: true, mesh: null, update: () => {}, ...extra };
}

/** The hero at x 0..1, y 0..2, facing right unless told otherwise. */
function hero(facingRight = true): Entity {
  return ent('player', 0, 0, 1, 2, { facingRight });
}

describe('knife constants', () => {
  test('range, swing, cooldown and points factor match the rules', () => {
    expect(KNIFE_RANGE).toBe(1.8);
    expect(KNIFE_MS).toBe(210);
    expect(KNIFE_COOLDOWN_MS).toBe(300);
    expect(KNIFE_POINTS_FACTOR).toBe(2);
  });
});

describe('knifeVictims()', () => {
  test('soldier at the range edge (gap = KNIFE_RANGE) is a victim', () => {
    const s = ent('enemy-soldier', 1 + KNIFE_RANGE, 0);
    expect(knifeVictims(hero(), [s])).toEqual([s]);
  });

  test('soldier just past the range edge is not a victim', () => {
    const s = ent('enemy-soldier', 1 + KNIFE_RANGE + 0.01, 0);
    expect(knifeVictims(hero(), [s])).toEqual([]);
  });

  test('turret in reach is a victim', () => {
    const t = ent('enemy-turret', 1.5, 0);
    expect(knifeVictims(hero(), [t])).toEqual([t]);
  });

  test('enemy fully behind the hero is not a victim', () => {
    const s = ent('enemy-soldier', -2, 0, 1, 2);
    expect(knifeVictims(hero(), [s])).toEqual([]);
  });

  test('drone is never a victim', () => {
    const d = ent('enemy-drone', 1.5, 0);
    expect(knifeVictims(hero(), [d])).toEqual([]);
  });

  test('boss is never a victim', () => {
    const b = ent('boss', 1.5, 0, 4, 4);
    expect(knifeVictims(hero(), [b])).toEqual([]);
  });

  test('prisoner is never a victim', () => {
    const p = ent('prisoner', 1.5, 0);
    expect(knifeVictims(hero(), [p])).toEqual([]);
  });

  test('enemy at a different height is not a victim', () => {
    const s = ent('enemy-soldier', 1.5, 5);
    expect(knifeVictims(hero(), [s])).toEqual([]);
  });

  test('facing left: soldier on the left in reach is a victim', () => {
    const s = ent('enemy-soldier', -1.5 - 1, 0); // its right edge is 1.5 left of the hero's front (x 0)
    expect(knifeVictims(hero(false), [s])).toEqual([s]);
  });

  test('facing left: soldier on the right is fully behind and is not a victim', () => {
    const s = ent('enemy-soldier', 1.5, 0);
    expect(knifeVictims(hero(false), [s])).toEqual([]);
  });

  test('an enemy overlapping the hero body counts as in front', () => {
    const s = ent('enemy-soldier', 0.5, 0);
    expect(knifeVictims(hero(), [s])).toEqual([s]);
  });

  test('dead enemy is not a victim', () => {
    const s = ent('enemy-soldier', 1.5, 0, 1, 2, { alive: false });
    expect(knifeVictims(hero(), [s])).toEqual([]);
  });

  test('returns every victim in reach, and only those', () => {
    const near = ent('enemy-soldier', 1.5, 0);
    const far = ent('enemy-soldier', 6, 0);
    const turret = ent('enemy-turret', 2, 0);
    expect(knifeVictims(hero(), [near, far, turret])).toEqual([near, turret]);
  });
});
