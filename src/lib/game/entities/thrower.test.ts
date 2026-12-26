import { test, expect, describe } from 'bun:test';
import type { Entity, World, ActionMap } from '../types.js';
import type { GameEvent } from '../events.js';
import { createThrower, throwVelocity, THROW_RANGE, FIRST_THROW_MS, WINDUP_MS, CYCLE_MS } from './thrower.js';
import { createEnemyGrenade, THROW_FLIGHT_MS, ENEMY_GRENADE_GRAVITY } from './enemy-grenade.js';
import { createPlayer } from './player.js';

const DT = 16;

/** A world that records events and spawns grenades (like game.ts buildEntity does for them). */
function makeWorld(entities: Entity[], events: GameEvent[] = []): World {
  const actions: ActionMap = { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false };
  const world: World = {
    entities,
    actions,
    spawn(t) {
      if (t.type === 'grenade-enemy') entities.push(createEnemyGrenade(t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.landY ?? 0));
    },
    kill(e) { e.alive = false; },
    emit(e) { events.push(e); },
    camera: { x: 0 },
  };
  return world;
}

/** Hero whose centre is at cx, feet at y. */
function heroAt(cx: number, y = 1): Entity {
  const p = createPlayer(cx - 0.5, y);
  return p as unknown as Entity;
}

describe('throwVelocity()', () => {
  test('a grenade stepped at 16 ms lands within 0.3 units of the target', () => {
    const targets = [
      { name: 'right', to: { x: 10, y: 1 } },
      { name: 'left', to: { x: -6, y: 1 } },
      { name: 'higher', to: { x: 8, y: 6 } },
      { name: 'lower', to: { x: 8, y: -2 } },
    ];
    for (const { name, to } of targets) {
      const from = { x: 0, y: 4 };
      const v = throwVelocity(from, to);
      const g = createEnemyGrenade(from.x - 0.2, from.y - 0.2, v.vx, v.vy, to.y);
      const events: GameEvent[] = [];
      const world = makeWorld([g], events);
      let guard = 0;
      while (!g.detonate && guard++ < 1000) g.update(DT, world);
      const cx = g.x + g.w / 2;
      const cy = g.y + g.h / 2;
      expect(Math.abs(cx - to.x), `${name} x`).toBeLessThan(0.3);
      expect(Math.abs(cy - to.y), `${name} y`).toBeLessThan(0.3);
      expect(events.filter(e => e.type === 'explosion')).toHaveLength(1);
    }
  });
});

describe('thrower timing', () => {
  test('the first wind-up starts at least 900 ms after the hero comes in range', () => {
    const thrower = createThrower(0, 1);
    const hero = heroAt(5);
    const events: GameEvent[] = [];
    const world = makeWorld([thrower, hero], events);
    let t = 0;
    let firstThrow = -1;
    while (firstThrow < 0 && t < 10000) {
      thrower.update(DT, world);
      t += DT;
      if (events.some(e => e.type === 'enemy-throw')) firstThrow = t;
    }
    expect(firstThrow).toBeGreaterThanOrEqual(FIRST_THROW_MS + WINDUP_MS - DT);
  });

  test('throws come every CYCLE_MS while the hero stays in range, with no drift', () => {
    const thrower = createThrower(0, 1);
    const hero = heroAt(5);
    const events: GameEvent[] = [];
    const world = makeWorld([thrower, hero], events);
    const times: number[] = [];
    let t = 0;
    while (times.length < 6 && t < 30000) {
      thrower.update(DT, world);
      t += DT;
      if (events.filter(e => e.type === 'enemy-throw').length > times.length) times.push(t);
    }
    expect(times).toHaveLength(6);
    for (let i = 1; i < times.length; i++) {
      expect(Math.abs((times[i] - times[i - 1]) - CYCLE_MS)).toBeLessThanOrEqual(DT);
    }
    // no drift: the 5th gap is still one cycle, not several ticks longer
    expect(Math.abs((times[5] - times[0]) - 5 * CYCLE_MS)).toBeLessThanOrEqual(DT);
  });

  test('every throw is preceded by a telegraphed wind-up of WINDUP_MS', () => {
    const thrower = createThrower(0, 1);
    const hero = heroAt(5);
    const events: GameEvent[] = [];
    const world = makeWorld([thrower, hero], events);
    let telegraphStart = -1;
    let throws = 0;
    let t = 0;
    while (throws < 3 && t < 30000) {
      thrower.update(DT, world);
      t += DT;
      if (thrower.telegraph && telegraphStart < 0) telegraphStart = t;
      const n = events.filter(e => e.type === 'enemy-throw').length;
      if (n > throws) {
        expect(telegraphStart).toBeGreaterThan(0);
        expect(Math.abs((t - telegraphStart) - WINDUP_MS)).toBeLessThanOrEqual(DT);
        expect(thrower.telegraph).toBe(false);
        throws = n;
        telegraphStart = -1;
      }
    }
    expect(throws).toBe(3);
  });

  test('no wind-up and no throw while the hero is out of range', () => {
    const thrower = createThrower(0, 1);
    const hero = heroAt(THROW_RANGE + 5);
    const events: GameEvent[] = [];
    const world = makeWorld([thrower, hero], events);
    for (let t = 0; t < 10000; t += DT) {
      thrower.update(DT, world);
      expect(thrower.telegraph).toBe(false);
    }
    expect(events.filter(e => e.type === 'enemy-throw')).toHaveLength(0);
    expect(thrower.alert).toBe(false);
  });

  test('the wind-up waits when the hero is out of range at the moment it would start', () => {
    const thrower = createThrower(0, 1);
    const hero = heroAt(5);
    const events: GameEvent[] = [];
    const world = makeWorld([thrower, hero], events);
    // stay out of range past the first wind-up time, then come back
    hero.x = THROW_RANGE + 10;
    for (let t = 0; t < FIRST_THROW_MS + 500; t += DT) thrower.update(DT, world);
    expect(thrower.telegraph).toBe(false);
    hero.x = 4.5;
    let t = 0;
    while (!thrower.telegraph && t < 5000) { thrower.update(DT, world); t += DT; }
    expect(t).toBeGreaterThanOrEqual(FIRST_THROW_MS - DT);
  });

  test('the thrower faces the hero, and holds facing during the wind-up', () => {
    const thrower = createThrower(10, 1);
    const hero = heroAt(20);
    const world = makeWorld([thrower, hero]);
    thrower.update(DT, world);
    expect(thrower.facingRight).toBe(true);
    // wait for the wind-up, then move the hero behind: facing stays put during the wind-up
    let t = 0;
    while (!thrower.telegraph && t < 5000) { thrower.update(DT, world); t += DT; }
    hero.x = 0;
    thrower.update(DT, world);
    expect(thrower.telegraph).toBe(true);
    expect(thrower.facingRight).toBe(true);
  });
});

describe('thrower and grenade', () => {
  test('the grenade is aimed at the hero feet at the throw and does not follow later', () => {
    const thrower = createThrower(0, 1);
    const hero = heroAt(6, 1);
    const events: GameEvent[] = [];
    const world = makeWorld([thrower, hero], events);
    let g: Entity | undefined;
    let t = 0;
    while (!g && t < 5000) {
      thrower.update(DT, world);
      t += DT;
      g = world.entities.find(e => e.type === 'grenade-enemy');
    }
    expect(g).toBeDefined();
    const landY = (g as unknown as { landY: number }).landY;
    expect(landY).toBe(hero.y);
  });
});

describe('thrower: off screen', () => {
  test('he never winds up outside the view, and waits the full first delay after he comes into view', () => {
    const thrower = createThrower(12, 1);
    const hero = { id: 999, type: 'player', x: 0, y: 1, vx: 0, vy: 0, w: 0.8, h: 1.8, alive: true, mesh: null, update() {} } as unknown as Entity;
    const world = makeWorld([thrower, hero]);
    world.camera = { x: 0, halfView: 10 };
    for (let t = 0; t < 5000; t += DT) { thrower.update(DT, world); expect(thrower.telegraph).toBe(false); }
    world.camera = { x: 6, halfView: 10 }; // centre 12.4 is inside the fight zone edge 12.75
    let waited = 0;
    while (!thrower.telegraph && waited < 5000) { thrower.update(DT, world); waited += DT; }
    expect(waited).toBeGreaterThanOrEqual(FIRST_THROW_MS);
    expect(waited).toBeLessThan(FIRST_THROW_MS + 3 * DT);
  });
});
