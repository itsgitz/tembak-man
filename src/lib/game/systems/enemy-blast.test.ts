import { test, expect, describe } from 'bun:test';
import type { Entity, World, ActionMap } from '../types.js';
import type { GameEvent } from '../events.js';
import { processCollisions, type CollisionContext } from './collision.js';
import { createThrower } from '../entities/thrower.js';
import { createEnemyGrenade } from '../entities/enemy-grenade.js';
import { createPlayer, CROUCH_H } from '../entities/player.js';
import { createGround } from '../entities/terrain.js';
import { createSoldier } from '../entities/enemies.js';
import { createPrisoner } from '../entities/prisoner.js';
import { createPickup, PICKUP_W } from '../entities/pickup.js';
import { PRISONER_W } from '../entities/prisoner.js';

const DT = 16;

interface Rig {
  entities: Entity[];
  world: World;
  events: GameEvent[];
  lives: () => number;
  hero: Entity;
  actions: ActionMap;
  /** Runs ticks until no grenade is alive, or the limit. */
  run(ms: number): void;
}

function rig(heroX: number, opts: { ctxLives?: number } = {}): Rig {
  const actions: ActionMap = { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false };
  const entities: Entity[] = [];
  const events: GameEvent[] = [];
  let lives = opts.ctxLives ?? 3;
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
  const ctx: CollisionContext = {
    score: 0,
    lives,
    onScoreChange() {},
    onLivesChange(n) { lives = n; },
    onGameOver() {},
  };
  const hero = createPlayer(heroX - 0.5, 1) as unknown as Entity;
  entities.push(createGround({ x: 0, width: 200, y: 0, height: 1 }) as unknown as Entity, hero);
  entities.push(createThrower(heroX - 6.5, 1) as unknown as Entity);
  const run = (ms: number) => {
    for (let t = 0; t < ms; t += DT) {
      for (const e of [...entities]) if (e.alive) e.update(DT, world);
      processCollisions(world, { ...ctx, lives, onLivesChange: (n) => { lives = n; } });
      for (let i = entities.length - 1; i >= 0; i--) if (!entities[i].alive) entities.splice(i, 1);
    }
  };
  return { entities, world, events, lives: () => lives, hero, actions, run };
}

describe('enemy grenade blast, end to end through the thrower', () => {
  test('a hero who stands still is hit once', () => {
    const r = rig(16);
    r.run(3000);
    expect(r.events.filter(e => e.type === 'enemy-throw')).toHaveLength(1);
    expect(r.events.filter(e => e.type === 'explosion' && e.kind === 'grenade')).toHaveLength(1);
    expect(r.events.filter(e => e.type === 'player-hit')).toHaveLength(1);
    expect(r.lives()).toBe(2);
  });

  test('a hero who runs away from the target is not hit', () => {
    const r = rig(16);
    r.actions.right = true;
    r.run(3000);
    expect(r.events.filter(e => e.type === 'enemy-throw')).toHaveLength(1);
    expect(r.events.filter(e => e.type === 'explosion' && e.kind === 'grenade')).toHaveLength(1);
    expect(r.lives()).toBe(3);
  });

  test('a crouched hero is hit too', () => {
    const r = rig(16);
    r.actions.down = true;
    r.run(3000);
    expect(r.hero.h).toBeCloseTo(CROUCH_H, 9);
    expect(r.lives()).toBe(2);
  });

  test('an invincible hero is not hurt, and the grenade still ends', () => {
    const r = rig(16);
    r.hero.invincible = true;
    (r.hero as Entity & { invincibleTimer: number }).invincibleTimer = 100000;
    r.run(3000);
    expect(r.lives()).toBe(3);
    expect(r.entities.some(e => e.type === 'grenade-enemy')).toBe(false);
  });

  test('one grenade costs at most one life', () => {
    const r = rig(16);
    r.run(3000);
    expect(r.lives()).toBe(2);
    // the same grenade blast cannot count again on a later tick
    r.run(2000);
    expect(r.lives()).toBe(2);
  });

  test('the blast does not hurt enemies, prisoners or crates', () => {
    const r = rig(16);
    // inside the blast reach of the target (the hero's feet at x 16.5), but not touching the hero
    // the hero's left edge is at 15.5: the prisoner and the crate end 0.2 short of it
    const soldier = createSoldier(14.6, 1);
    soldier.update = () => {};
    const prisoner = createPrisoner(15.3 - PRISONER_W, 1, { kind: 'points', points: 1000 });
    const crate = createPickup(15.3 - PRISONER_W - 0.4 - PICKUP_W, 1, 'machinegun');
    r.entities.push(soldier as unknown as Entity, prisoner as unknown as Entity, crate as unknown as Entity);
    r.run(3000);
    expect(r.lives()).toBe(2);
    expect(soldier.alive).toBe(true);
    expect(prisoner.alive).toBe(true);
    expect(prisoner.prisonerState).toBe('tied');
    expect(crate.alive).toBe(true);
    expect(r.events.some(e => e.type === 'enemy-death')).toBe(false);
  });
});
