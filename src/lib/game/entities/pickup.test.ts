import { test, expect, describe } from 'bun:test';
import { createPickup, PICKUP_W, PICKUP_H } from './pickup.js';

describe('createPickup()', () => {
  test('is a static pickup with the given weapon, sized 1.4 x 1.2', () => {
    const p = createPickup(38, 1, 'machinegun');
    expect(p.type).toBe('pickup');
    expect(p.weapon).toBe('machinegun');
    expect([p.w, p.h]).toEqual([PICKUP_W, PICKUP_H]);
    expect([p.w, p.h]).toEqual([1.4, 1.2]);
    expect(p.vx).toBe(0);
    expect(p.vy).toBe(0);
    expect(p.alive).toBe(true);
  });
});
