import { test, expect, describe } from 'bun:test';
import type { Entity, World } from '../types.js';
import { createRewardDrop, REWARD_ARM_MS, DROP_DISTANCE, HOP_MS } from './reward-item.js';
import { PICKUP_W, PICKUP_H } from './pickup.js';

const world = { entities: [], actions: {}, spawn() {}, kill() {}, emit() {}, camera: { x: 0 } } as unknown as World;

function run(item: Entity, ms: number): void {
  for (let t = 0; t < ms; t += 16) item.update(16, world);
}

describe('dropped reward items', () => {
  test('a grenade drop is a pickup with its reward and an arming delay', () => {
    const item = createRewardDrop(10, 5, { kind: 'grenades', count: 5 }, true);
    expect(item.type).toBe('pickup');
    expect(item.reward).toEqual({ kind: 'grenades', count: 5 });
    expect(item.weapon).toBeUndefined();
    expect(item.armMs).toBe(REWARD_ARM_MS);
    expect(REWARD_ARM_MS).toBe(400);
    expect(item.w).toBe(PICKUP_W);
    expect(item.h).toBe(PICKUP_H);
  });

  test('a weapon drop looks like a crate: it has the weapon, no reward data, and the same delay', () => {
    const item = createRewardDrop(10, 5, { kind: 'weapon', weapon: 'machinegun' }, true);
    expect(item.type).toBe('pickup');
    expect(item.weapon).toBe('machinegun');
    expect(item.reward).toBeUndefined();
    expect(item.armMs).toBe(REWARD_ARM_MS);
  });

  test('the item hops to the side the hero faces, about 2 units away, and lands on the same floor', () => {
    const item = createRewardDrop(10, 5, { kind: 'points', points: 1000 }, true);
    expect(DROP_DISTANCE).toBe(2);
    let peak = 0;
    for (let t = 0; t < HOP_MS + 100; t += 16) {
      item.update(16, world);
      peak = Math.max(peak, item.y);
    }
    expect(item.x).toBeCloseTo(12, 5);
    expect(item.y).toBeCloseTo(5, 5);
    expect(peak).toBeGreaterThan(5.5);
  });

  test('a drop toward the left hops left', () => {
    const item = createRewardDrop(10, 5, { kind: 'points', points: 1000 }, false);
    run(item, HOP_MS + 100);
    expect(item.x).toBeCloseTo(8, 5);
    expect(item.y).toBeCloseTo(5, 5);
  });

  test('the arming delay counts down in update and reaches zero', () => {
    const item = createRewardDrop(10, 5, { kind: 'grenades', count: 5 }, true);
    run(item, 200);
    expect(item.armMs!).toBeGreaterThan(0);
    run(item, 400);
    expect(item.armMs).toBe(0);
  });
});
