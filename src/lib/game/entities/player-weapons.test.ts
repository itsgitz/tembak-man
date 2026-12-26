import { test, expect, describe } from 'bun:test';
import { createPlayer, onLifeLost, MAX_GRENADES } from './player.js';
import { createBullet } from './bullet.js';
import { createActionMap } from '../systems/input.js';
import { processCollisions } from '../systems/collision.js';
import type { Entity, World } from '../types.js';
import type { PlayerEntity } from './player.js';

const DT = 1000 / 60;

interface Spawned { type: string; x: number; y: number; vx: number; vy: number; w?: number; h?: number; damage?: number; weapon?: string }

function harness(entities: Entity[]) {
  const spawned: Spawned[] = [];
  const events: any[] = [];
  const world: World = {
    entities,
    actions: createActionMap(),
    spawn(t) {
      spawned.push(t as Spawned);
      if (t.type === 'bullet-player') {
        const b = createBullet('bullet-player', t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h);
        b.damage = t.damage; b.weapon = t.weapon as any;
        entities.push(b);
      }
    },
    kill(e) { e.alive = false; },
    emit(ev) { events.push(ev); },
    camera: { x: 0 },
  };
  const ctx = { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} };
  return { world, spawned, events, ctx };
}

/** Run `ms` of simulation with shoot held (optionally also left/up), return the shots fired. */
function fire(p: PlayerEntity, ms: number, opts: { hold?: boolean; right?: boolean; left?: boolean; up?: boolean } = {}) {
  const entities: Entity[] = [p];
  const h = harness(entities);
  h.world.actions.shoot = opts.hold ?? true;
  h.world.actions.right = !!opts.right;
  h.world.actions.left = !!opts.left;
  h.world.actions.up = !!opts.up;
  for (let t = 0; t < ms; t += DT) {
    p.update(DT, h.world);
    processCollisions(h.world, h.ctx);
  }
  return { shots: h.spawned.filter((s) => s.type === 'bullet-player'), events: h.events.filter((e) => e.type === 'shoot'), world: h.world, entities };
}

function player(): PlayerEntity {
  const p = createPlayer(5, 1);
  p.onGround = true;
  return p;
}

describe('firing rate over one simulated second', () => {
  test('pistol fires 5 shots a second', () => {
    expect(fire(player(), 1000).shots.length).toBe(5);
  });

  test('machine gun fires clearly faster: 12 or 13 shots a second', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 200;
    const n = fire(p, 1000).shots.length;
    expect(n).toBeGreaterThanOrEqual(12);
    expect(n).toBeLessThanOrEqual(13);
  });

  test('machine gun uses one ammo per shot', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 200;
    const n = fire(p, 1000).shots.length;
    expect(p.ammo).toBe(200 - n);
    expect(p.weapon).toBe('machinegun');
  });

  test('bullets carry the weapon damage and weapon id', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 100;
    const shot = fire(p, 100).shots[0];
    expect(shot.damage).toBe(6);
    expect(shot.weapon).toBe('machinegun');
    const pistolShot = fire(player(), 100).shots[0];
    expect(pistolShot.damage).toBe(10);
    expect(pistolShot.weapon).toBe('pistol');
  });

  test('the shoot event names the weapon', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 100;
    expect(fire(p, 100).events[0].weapon).toBe('machinegun');
  });

  test('machine gun bullets fly at speed 26 to the right', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 100;
    expect(fire(p, 100).shots[0].vx).toBe(26);
  });
});

describe('ammo runs out', () => {
  test('the last round returns the pistol, and the next shot is a pistol shot', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 2;
    // 150 ms: the two machine gun rounds only (the pistol would fire again at 200 ms)
    const first = fire(p, 150);
    expect(first.shots.length).toBe(2);
    expect(p.weapon).toBe('pistol');
    expect(p.ammo).toBe(Infinity);
    p.bulletCooldown = 0;
    const next = fire(p, 100);
    expect(next.shots[0].damage).toBe(10);
    expect(next.shots[0].weapon).toBe('pistol');
    expect(next.shots[0].vx).toBe(20);
  });
});

describe('a lost life returns the pistol', () => {
  test('onLifeLost() resets the weapon and refills grenades', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 50;
    p.grenades = 2;
    onLifeLost(p);
    expect(p.weapon).toBe('pistol');
    expect(p.ammo).toBe(Infinity);
    expect(p.grenades).toBe(MAX_GRENADES);
  });

  test('a bullet hit (player-hit) resets the weapon', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 50;
    const enemyBullet = createBullet('bullet-enemy', p.x, p.y, -5, 0);
    const entities: Entity[] = [p, enemyBullet];
    const h = harness(entities);
    processCollisions(h.world, { ...h.ctx, lives: 3 });
    expect(p.weapon).toBe('pistol');
    expect(p.ammo).toBe(Infinity);
  });

  test('a touch hit by an enemy resets the weapon', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 50;
    const enemy: Entity = { id: 1, type: 'enemy-soldier', x: p.x, y: p.y, vx: 0, vy: 0, w: 1, h: 2, alive: true, mesh: null, update() {} };
    const h = harness([p, enemy]);
    processCollisions(h.world, h.ctx);
    expect(p.weapon).toBe('pistol');
  });

});

describe('aim-up and running shots with the machine gun', () => {
  test('aim-up shots are vertical, one per trigger, at machine gun speed', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 100;
    const shots = fire(p, 1000, { up: true }).shots;
    expect(shots.length).toBeGreaterThanOrEqual(12);
    expect(shots.every((s) => s.vx === 0 && s.vy === 26)).toBe(true);
    expect(shots.every((s) => s.damage === 6)).toBe(true);
  });

  test('running shots keep the machine gun rate and the run speed is unchanged', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 100;
    const f = fire(p, 1000, { right: true });
    expect(f.shots.length).toBeGreaterThanOrEqual(12);
    expect(p.x).toBeGreaterThan(5 + 7);
  });

  test('jumping and shooting with the machine gun still fires', () => {
    const p = player();
    p.weapon = 'machinegun';
    p.ammo = 100;
    const entities: Entity[] = [p];
    const h = harness(entities);
    h.world.actions.shoot = true;
    h.world.actions.jump = true;
    p.update(DT, h.world);
    h.world.actions.jump = false;
    for (let t = 0; t < 500; t += DT) p.update(DT, h.world);
    expect(h.spawned.filter((s) => s.type === 'bullet-player').length).toBeGreaterThanOrEqual(6);
  });
});
