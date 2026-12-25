import { test, expect, describe } from 'bun:test';
import { ARENA_HALF, createArena, clampCameraCentre, clampX, bossSpawnInArena, BOSS_W } from './arena.js';

const VIEWS = [4, 10, 13.3, 16.2, 20];

describe('createArena', () => {
  test('arena is boss spawn ± ARENA_HALF (22)', () => {
    expect(ARENA_HALF).toBe(22);
    expect(createArena(175, 170)).toEqual({ left: 153, right: 197 });
  });
  test('left is pulled out to the player if the player stands further left', () => {
    expect(createArena(175, 120).left).toBe(120);
  });
});

describe('clampCameraCentre', () => {
  for (const hv of VIEWS) {
    test(`halfView ${hv}: camera keeps the view inside the arena`, () => {
      const arena = createArena(175, 170);
      const lo = arena.left + hv;
      const hi = arena.right - hv;
      if (hi < lo) {
        // view wider than the arena: the camera centres
        expect(clampCameraCentre(-1000, hv, arena.left, arena.right)).toBe((arena.left + arena.right) / 2);
        return;
      }
      expect(clampCameraCentre(-1000, hv, arena.left, arena.right)).toBe(lo);
      expect(clampCameraCentre(1000, hv, arena.left, arena.right)).toBe(hi);
      const mid = (lo + hi) / 2;
      expect(clampCameraCentre(mid, hv, arena.left, arena.right)).toBeCloseTo(mid, 9);
    });
    test(`halfView ${hv}: every player x in the arena can be on screen`, () => {
      const arena = createArena(175, 170);
      const w = 1;
      for (let px = arena.left; px <= arena.right - w; px += 0.25) {
        const cam = clampCameraCentre(px + 0.5, hv, arena.left, arena.right);
        const onScreen = px >= cam - hv && px + w <= cam + hv;
        expect(onScreen).toBe(true);
      }
    });
  }
  test('a view wider than the arena centres the camera', () => {
    expect(clampCameraCentre(0, 20, 158, 192)).toBe(175);
  });
  test('stage clamp works for any halfView (narrow and wide)', () => {
    expect(clampCameraCentre(0, 4, 0, 200)).toBe(4);
    expect(clampCameraCentre(500, 4, 0, 200)).toBe(196);
    expect(clampCameraCentre(0, 120, 0, 200)).toBe(100);
  });
});

describe('clampX', () => {
  test('keeps an entity inside [min, max - w]', () => {
    expect(clampX(-5, 1, 0, 10)).toBe(0);
    expect(clampX(20, 1, 0, 10)).toBe(9);
    expect(clampX(5, 1, 0, 10)).toBe(5);
  });
  test('narrower range than the entity pins to min', () => {
    expect(clampX(5, 4, 0, 2)).toBe(0);
  });
});

describe('bossSpawnInArena', () => {
  test('boss starts just past the right edge of the view, off screen', () => {
    const arena = createArena(175, 165);
    const x = bossSpawnInArena(175, 165, 10, arena);
    expect(x).toBeGreaterThanOrEqual(165 + 10); // not on screen at spawn
    expect(x).toBe(176);
  });
  test('boss never spawns past right - width', () => {
    const arena = createArena(175, 165);
    expect(bossSpawnInArena(175, 300, 10, arena)).toBe(arena.right - BOSS_W);
  });
  test('boss never spawns left of the arena', () => {
    const arena = createArena(175, 165);
    expect(bossSpawnInArena(0, 0, 4, arena)).toBe(arena.left);
  });
});
