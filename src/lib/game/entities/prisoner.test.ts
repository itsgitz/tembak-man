import { test, expect, describe } from 'bun:test';
import type { Entity, World } from '../types.js';
import { createPrisoner, freePrisoner, PRISONER_W, PRISONER_H, FREED_MS, RUN_SPEED, RUN_MS } from './prisoner.js';
import { createPlatform, createGround } from './terrain.js';
import { PIT_DEATH_Y } from './player.js';

function worldWith(entities: Entity[]): World {
  return {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn: () => {},
    kill: (e) => { e.alive = false; },
    emit: () => {},
    camera: { x: 0 },
  };
}

/** Advance in 16 ms steps, like the game loop does. */
function run(p: Entity, world: World, ms: number): void {
  for (let t = 0; t < ms; t += 16) p.update(16, world);
}

const ground = createGround({ x: 0, width: 200, y: 0, height: 1 });

describe('prisoner entity', () => {
  test('is a 1 x 2 prisoner, tied at first, carrying its reward', () => {
    const p = createPrisoner(10, 1, { kind: 'points', points: 1000 });
    expect(p.type).toBe('prisoner');
    expect(p.w).toBe(PRISONER_W);
    expect(p.h).toBe(PRISONER_H);
    expect(p.prisonerState).toBe('tied');
    expect(p.reward).toEqual({ kind: 'points', points: 1000 });
    expect(p.alive).toBe(true);
  });

  test('every prisoner has its own entity id', () => {
    const a = createPrisoner(10, 1, { kind: 'points', points: 1 });
    const b = createPrisoner(20, 1, { kind: 'points', points: 1 });
    expect(a.id).not.toBe(b.id);
  });

  test('a tied prisoner stays put', () => {
    const p = createPrisoner(10, 1, { kind: 'points', points: 1 });
    run(p, worldWith([ground, p]), 3000);
    expect(p.x).toBe(10);
    expect(p.y).toBe(1);
    expect(p.prisonerState).toBe('tied');
  });

  test('freeing a tied prisoner: freed (no walk) for about 700 ms, then runs left at 9 u/s', () => {
    const p = createPrisoner(10, 1, { kind: 'points', points: 1 });
    const world = worldWith([ground, p]);
    freePrisoner(p);
    expect(p.prisonerState).toBe('freed');
    run(p, world, FREED_MS - 100);
    expect(p.prisonerState).toBe('freed');
    expect(p.x).toBe(10);
    run(p, world, 200);
    expect(p.prisonerState).toBe('running');
    expect(p.facingRight).toBe(false);
    const x0 = p.x;
    run(p, world, 1000);
    expect(p.x).toBeCloseTo(x0 - RUN_SPEED, 0);
  });

  test('the running prisoner falls off a platform edge onto the ground below', () => {
    const platform = createPlatform({ x: 40, y: 4, width: 15, height: 1 }); // top at y 5
    const p = createPrisoner(44, 5, { kind: 'points', points: 1 });
    const world = worldWith([ground, platform, p]);
    freePrisoner(p);
    run(p, world, FREED_MS + 20);
    expect(p.prisonerState).toBe('running');
    run(p, world, 1500); // walks off the edge (about 0.5 s), then falls about 0.5 s
    expect(p.x).toBeLessThan(40);
    expect(p.y).toBeCloseTo(1, 5);
    expect(p.alive).toBe(true);
  });

  test('the running prisoner leaves the level after its run time', () => {
    const p = createPrisoner(100, 1, { kind: 'points', points: 1 });
    const world = worldWith([ground, p]);
    freePrisoner(p);
    run(p, world, FREED_MS + RUN_MS - 100);
    expect(p.alive).toBe(true);
    run(p, world, 300);
    expect(p.alive).toBe(false);
  });

  test('the running prisoner is removed when it falls below the pit line', () => {
    // no ground under the prisoner: it falls past the pit line
    const p = createPrisoner(100, 1, { kind: 'points', points: 1 });
    const world = worldWith([p]);
    freePrisoner(p);
    for (let i = 0; i < 600 && p.alive; i++) p.update(16, world);
    expect(p.y).toBeLessThan(PIT_DEATH_Y + 0.01);
    expect(p.alive).toBe(false);
  });
});
