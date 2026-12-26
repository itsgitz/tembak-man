import { test, expect, describe } from 'bun:test';
import type { Entity, World } from '../types.js';
import {
  createSoldier, SOLDIER_ADVANCE_SPEED, SOLDIER_STOP_GAP, SOLDIER_STOP_STEP,
  SOLDIER_RESUME_GAP, SOLDIER_LEASH, SOLDIER_FIRST_SHOT_MS, SOLDIER_GROUND_MARGIN, SOLDIER_SPACING,
} from './enemies.js';
import { createGround, createPlatform } from './terrain.js';

function makeWorld(entities: Entity[], cameraX = 0, halfView?: number): World & { spawned: any[] } {
  const spawned: any[] = [];
  return {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, down: false },
    spawn(t) { spawned.push(t); },
    kill(e) { e.alive = false; },
    emit() {},
    camera: halfView === undefined ? { x: cameraX } : { x: cameraX, halfView },
    spawned,
  };
}

function heroAt(x: number, y = 1, w = 1, h = 2): Entity {
  return { id: 900, type: 'player', x, y, vx: 0, vy: 0, w, h, alive: true, mesh: null, update() {} } as Entity;
}

function run(world: World, entities: Entity[], ms: number, dt = 16): void {
  for (let t = 0; t < ms; t += dt) for (const e of entities) if (e.alive) e.update(dt, world);
}

describe('soldier advance', () => {
  test('walks toward the hero at 3 units/s and stops at the stop distance', () => {
    const soldier = createSoldier(20, 1);
    const hero = heroAt(0);
    const world = makeWorld([hero, soldier]);
    soldier.update(100, world);
    expect(soldier.x).toBeCloseTo(20 - SOLDIER_ADVANCE_SPEED * 0.1, 9);
    expect(soldier.vx).toBeLessThan(0);
    expect(soldier.facingRight).toBe(false);

    run(world, [soldier], 10000);
    // hitbox edge gap between hero right edge (1) and soldier left edge
    expect(soldier.x - (hero.x + hero.w)).toBeCloseTo(SOLDIER_STOP_GAP, 6);
    expect(soldier.vx).toBe(0);
  });

  test('faces the hero on either side', () => {
    const rightHero = heroAt(20);
    const leftSoldier = createSoldier(10, 1);
    const worldA = makeWorld([rightHero, leftSoldier]);
    leftSoldier.update(16, worldA);
    expect(leftSoldier.facingRight).toBe(true);

    const leftHero = heroAt(0);
    const rightSoldier = createSoldier(15, 1);
    const worldB = makeWorld([leftHero, rightSoldier]);
    rightSoldier.update(16, worldB);
    expect(rightSoldier.facingRight).toBe(false);
  });

  test('two soldiers arriving together keep about 1.6 units between their hitboxes', () => {
    const hero = heroAt(0);
    const a = createSoldier(20, 1, 5, 0);
    const b = createSoldier(22, 1, 5, 1);
    const world = makeWorld([hero, a, b]);
    run(world, [a, b], 12000);
    expect(a.x - (hero.x + hero.w)).toBeCloseTo(SOLDIER_STOP_GAP, 6);
    expect(b.x - (hero.x + hero.w)).toBeCloseTo(SOLDIER_STOP_GAP + SOLDIER_STOP_STEP, 6);
    expect(b.x - (a.x + a.w)).toBeCloseTo(SOLDIER_STOP_STEP - a.w, 6);
    expect(b.x - (a.x + a.w)).toBeCloseTo(1.6, 6);
  });

  test('stops when the hero comes closer and resumes only past the 2-unit resume band', () => {
    const hero = heroAt(0);
    const soldier = createSoldier(20, 1);
    const world = makeWorld([hero, soldier]);
    run(world, [soldier], 10000);
    const stopX = soldier.x;
    expect(soldier.x - (hero.x + hero.w)).toBeCloseTo(SOLDIER_STOP_GAP, 6);

    // hero moves 1 unit away: still inside the resume band, no move
    hero.x = -1;
    run(world, [soldier], 500);
    expect(soldier.x).toBeCloseTo(stopX, 9);

    // hero moves 2 units further than the stop distance: resumes
    hero.x = -2.1;
    soldier.update(100, world);
    expect(soldier.x).toBeLessThan(stopX - 0.1);
  });

  test('hero closer than the stop distance: stands, shoots, never retreats', () => {
    const hero = heroAt(4);
    const soldier = createSoldier(9, 1);
    const world = makeWorld([hero, soldier], 4, 20);
    const x0 = soldier.x;
    run(world, [soldier], 1000);
    expect(soldier.x).toBe(x0);
    expect(soldier.vx).toBe(0);
    expect(soldier.alert).toBe(true);
  });

  test('leash stops advance 14 units from spawn in both directions', () => {
    const rightHero = heroAt(34);
    const rightSoldier = createSoldier(10, 1); // home 10, right limit 24
    run(makeWorld([rightHero, rightSoldier]), [rightSoldier], 10000);
    expect(rightSoldier.x).toBeCloseTo(10 + SOLDIER_LEASH, 6);

    const leftHero = heroAt(-13);
    const leftSoldier = createSoldier(10, 1); // home 10, left limit -4
    run(makeWorld([leftHero, leftSoldier]), [leftSoldier], 10000);
    expect(leftSoldier.x).toBeCloseTo(10 - SOLDIER_LEASH, 6);
  });

  test('never walks off the ground segment that carries him', () => {
    const g1 = createGround({ x: 0, width: 10, y: 0, height: 1 });
    const g2 = createGround({ x: 12, width: 10, y: 0, height: 1 });
    const hero = heroAt(18);
    const soldier = createSoldier(8, 1);
    const world = makeWorld([hero, soldier, g1, g2]);
    run(world, [soldier], 3000);
    expect(soldier.y).toBe(1);
    expect(soldier.x).toBeCloseTo(10 - SOLDIER_GROUND_MARGIN - soldier.w, 6);
  });

  test('never walks off a platform top', () => {
    const platform = createPlatform({ x: 5, y: 4, width: 10, height: 1 });
    const hero = heroAt(25, 5);
    const soldier = createSoldier(12, 5);
    const world = makeWorld([hero, soldier, platform]);
    run(world, [soldier], 3000);
    expect(soldier.y).toBe(5);
    expect(soldier.x).toBeCloseTo(5 + 10 - SOLDIER_GROUND_MARGIN - soldier.w, 6);
  });

  test('without terrain there is no ground clamp', () => {
    const hero = heroAt(0);
    const soldier = createSoldier(20, 1);
    run(makeWorld([hero, soldier]), [soldier], 10000);
    expect(soldier.x).toBeCloseTo(hero.x + hero.w + SOLDIER_STOP_GAP, 6);
  });

  test('an advance bound stops him at a border; null keeps the old patrol', () => {
    const hero = heroAt(34);
    const bounded = createSoldier(10, 1, 5, 0, { min: -Infinity, max: 20 });
    run(makeWorld([hero, bounded]), [bounded], 10000);
    expect(bounded.x).toBeCloseTo(20, 6);

    const heroRight = heroAt(15);
    const patrolOnly = createSoldier(5, 1, 5, 0, null);
    patrolOnly.update(100, makeWorld([heroRight, patrolOnly]));
    expect(patrolOnly.x).toBeLessThan(5); // patrols left instead of walking right toward the hero
  });
});

describe('soldier shooting', () => {
  test('first shot comes at least 700 ms after entering the zone, then every 2000 ms', () => {
    const hero = heroAt(5);
    const soldier = createSoldier(10, 1);
    const world = makeWorld([hero, soldier], 5, 20);
    const shots: number[] = [];
    let t = 0;
    for (; t < 5000; t += 16) {
      const before = world.spawned.length;
      soldier.update(16, world);
      if (world.spawned.length > before) shots.push(t + 16);
    }
    expect(shots.length).toBeGreaterThanOrEqual(2);
    expect(shots[0]).toBeGreaterThanOrEqual(SOLDIER_FIRST_SHOT_MS);
    expect(shots[0]).toBeLessThan(SOLDIER_FIRST_SHOT_MS + 32);
    expect(shots[1] - shots[0]).toBeGreaterThanOrEqual(1980);
    expect(shots[1] - shots[0]).toBeLessThanOrEqual(2032);
  });

  test('can shoot while advancing', () => {
    const hero = heroAt(15);
    const soldier = createSoldier(25, 1);
    const world = makeWorld([hero, soldier], 15, 30);
    const x0 = soldier.x;
    run(world, [soldier], 1000);
    expect(soldier.x).toBeLessThan(x0); // advanced
    expect(world.spawned.some((s) => s.type === 'bullet-enemy')).toBe(true);
  });

  test('a dead hero stops shots and he patrols instead', () => {
    const soldier = createSoldier(10, 1, 5);
    const world = makeWorld([soldier], 0, 20);
    run(world, [soldier], 5000);
    expect(world.spawned.length).toBe(0);
    expect(soldier.alert).toBe(false);
    expect(Math.abs(soldier.x - 10)).toBeLessThanOrEqual(5 + 1e-6);
  });
});

describe('soldiers keep apart', () => {
  test('two groups that meet, and a hero who runs past a pair: never closer than the spacing', () => {
    for (const heroX of [0, 60]) {
      const hero = heroAt(heroX);
      const group = [createSoldier(30, 1, 5, 0), createSoldier(32.4, 1, 5, 1), createSoldier(36, 1, 5, 0), createSoldier(38.4, 1, 5, 1)];
      const world = makeWorld([hero, ...group]);
      for (let t = 0; t < 12000; t += 16) {
        for (const s of group) s.update(16, world);
        const xs = group.map((s) => s.x).sort((a, b) => a - b);
        for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1] - 0.8).toBeGreaterThanOrEqual(SOLDIER_SPACING - 1e-6);
      }
    }
  });

  test('patrol stays inside the advance bounds, so he cannot wander into an arena', () => {
    const soldier = createSoldier(225, 1, 5, 0, { min: 147, max: 227.2 });
    const world = makeWorld([heroAt(100), soldier]);
    let max = -Infinity;
    for (let t = 0; t < 20000; t += 16) { soldier.update(16, world); max = Math.max(max, soldier.x); }
    expect(max).toBeLessThanOrEqual(227.2);
  });
});
