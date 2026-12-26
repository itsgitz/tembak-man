import { test, expect, describe } from 'bun:test';
import { processCollisions } from './collision.js';
import { createPlayer, MAX_GRENADES } from '../entities/player.js';
import { createPrisoner } from '../entities/prisoner.js';
import { createPickup } from '../entities/pickup.js';
import { createBullet } from '../entities/bullet.js';
import { createGrenade } from '../entities/grenade.js';
import { createSoldier } from '../entities/enemies.js';
import { GRENADE_CAP } from '../rewards.js';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';

interface Run {
  events: GameEvent[];
  kills: Entity[];
  spawned: Partial<Entity>[];
  score: number[];
  lives: number;
}

function run(entities: Entity[]): Run {
  const out: Run = { events: [], kills: [], spawned: [], score: [], lives: 3 };
  const world: World = {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn: (t) => { out.spawned.push(t); },
    kill: (e) => { e.alive = false; out.kills.push(e); },
    emit: (ev) => { out.events.push(ev); },
    camera: { x: 0 },
  };
  processCollisions(world, {
    score: 0, lives: 3,
    onScoreChange(p) { out.score.push(p); },
    onLivesChange(n) { out.lives = n; },
    onGameOver() {},
  });
  return out;
}

const reward = { kind: 'grenades' as const, count: 5 };

describe('freeing a prisoner', () => {
  test('the player touching a tied prisoner frees it, gives 300 points and drops the reward', () => {
    const p = createPlayer(10, 1);
    const pr = createPrisoner(10.5, 1, reward);
    const r = run([p, pr]);
    expect(pr.prisonerState).toBe('freed');
    expect(r.score).toEqual([300]);
    expect(r.events).toContainEqual({ type: 'prisoner-freed', x: pr.x, y: pr.y });
    expect(r.spawned).toContainEqual(expect.objectContaining({ type: 'pickup', x: pr.x, y: pr.y, reward }));
  });

  test('the order of the pair does not matter', () => {
    const pr = createPrisoner(10.5, 1, reward);
    const p = createPlayer(10, 1);
    const r = run([pr, p]);
    expect(pr.prisonerState).toBe('freed');
    expect(r.score).toEqual([300]);
  });

  test('a prisoner frees once: a second touch does nothing', () => {
    const p = createPlayer(10, 1);
    const pr = createPrisoner(10.5, 1, reward);
    run([p, pr]);
    const r = run([p, pr]);
    expect(r.score).toEqual([]);
    expect(r.spawned).toEqual([]);
    expect(r.events.filter((e) => e.type === 'prisoner-freed')).toEqual([]);
  });

  test('freeing works while the player is invincible', () => {
    const p = createPlayer(10, 1);
    p.invincible = true;
    const pr = createPrisoner(10.5, 1, reward);
    const r = run([p, pr]);
    expect(pr.prisonerState).toBe('freed');
    expect(r.score).toEqual([300]);
  });
});

describe('nothing else reacts to a prisoner', () => {
  test('player bullets pass through a tied prisoner', () => {
    const pr = createPrisoner(10, 1, reward);
    const b = createBullet('bullet-player', 10.2, 1.5, 20, 0, 0.4, 0.15);
    const r = run([pr, b]);
    expect(pr.alive).toBe(true);
    expect(pr.prisonerState).toBe('tied');
    expect(b.alive).toBe(true);
    expect(r.kills).toEqual([]);
  });

  test('enemy bullets pass through a tied prisoner', () => {
    const pr = createPrisoner(10, 1, reward);
    const b = createBullet('bullet-enemy', 10.2, 1.5, -10, 0);
    const r = run([pr, b]);
    expect(pr.prisonerState).toBe('tied');
    expect(r.kills).toEqual([]);
  });

  test('a grenade that explodes next to a prisoner kills the soldier there and spares the prisoner', () => {
    const pr = createPrisoner(10, 1, reward);
    const g = createGrenade(10, 1, 0, 0);
    const soldier = createSoldier(11, 1);
    const entities: Entity[] = [pr, soldier, g];
    g.fuse = 1;
    g.update(16, { entities, actions: {} as World['actions'], spawn() {}, kill: (e: Entity) => { e.alive = false; }, emit() {}, camera: { x: 0 } });
    const r = run(entities);
    expect(g.exploded).toBe(true);
    expect(g.alive).toBe(false);
    expect(soldier.alive).toBe(false);
    expect(r.score).toEqual([100]);
    expect(pr.alive).toBe(true);
    expect(pr.prisonerState).toBe('tied');
  });

  test('enemies do not touch prisoners: no life is lost and the prisoner stays tied', () => {
    const pr = createPrisoner(10, 1, reward);
    const enemy = createSoldier(10, 1);
    const r = run([pr, enemy]);
    expect(pr.prisonerState).toBe('tied');
    expect(r.lives).toBe(3);
    expect(r.kills).toEqual([]);
  });
});

describe('reward items', () => {
  test('grenades add to the player up to the cap of 20', () => {
    const p = createPlayer(10, 1);
    p.grenades = MAX_GRENADES;
    const bundle = createPickup(10, 1, 'machinegun');
    Object.assign(bundle, { weapon: undefined, reward: { kind: 'grenades', count: 5 } });
    run([p, bundle]);
    expect(p.grenades).toBe(15);
    p.grenades = 18;
    const again = createPickup(10, 1, 'machinegun');
    Object.assign(again, { weapon: undefined, reward: { kind: 'grenades', count: 5 } });
    run([p, again]);
    expect(p.grenades).toBe(GRENADE_CAP);
    expect(GRENADE_CAP).toBe(20);
  });

  test('a points item adds its points through the score callback and is used up', () => {
    const p = createPlayer(10, 1);
    const item = createPickup(10, 1, 'machinegun');
    Object.assign(item, { weapon: undefined, reward: { kind: 'points', points: 1000 } });
    const r = run([p, item]);
    expect(r.score).toEqual([1000]);
    expect(item.alive).toBe(false);
  });

  test('a weapon reward gives the weapon as a crate does', () => {
    const p = createPlayer(10, 1);
    const item = createPickup(10, 1, 'machinegun');
    const r = run([p, item]);
    expect(p.weapon).toBe('machinegun');
    expect(r.events).toContainEqual({ type: 'pickup', x: 10, y: 1, weapon: 'machinegun' });
  });

  test('a dropped item cannot be taken during its first 400 ms', () => {
    const p = createPlayer(10, 1);
    const item = createPickup(10, 1, 'machinegun');
    item.armMs = 400;
    run([p, item]);
    expect(item.alive).toBe(true);
    expect(p.weapon).toBe('pistol');
  });
});
