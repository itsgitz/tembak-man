import { test, expect, describe } from 'bun:test';
import { createPlayer, CROUCH_H } from './player.js';
import { createSoldier, createTurret } from './enemies.js';
import { processCollisions } from '../systems/collision.js';
import { buildPlayerTorsoFrames } from '../render/factories/player-frames.js';
import { HERO_IDS } from '../heroes.js';
import { createGround } from './terrain.js';
import { createBoss } from './boss.js';
import { createBullet } from './bullet.js';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';

function setup(enemies: Entity[]) {
  const hero = createPlayer(5, 1);
  hero.onGround = true;
  const events: GameEvent[] = [];
  const spawned: Partial<Entity>[] = [];
  const score: number[] = [];
  let lives = 3;
  const world: World = {
    entities: [hero, ...enemies],
    actions: { left: false, right: false, up: false, down: true, jump: false, shoot: true, grenade: false },
    spawn: (t) => { spawned.push(t); },
    kill: (e) => { e.alive = false; },
    emit: (e) => { events.push(e); },
    camera: { x: 0 },
  };
  const tick = () => {
    hero.update(16, world);
    processCollisions(world, {
      score: 0, lives,
      onScoreChange: (p) => { score.push(p); },
      onLivesChange: (n) => { lives = n; },
      onGameOver() {},
    });
    // stand in for the ground: landing resets the fall
    hero.y = 1; hero.vy = 0; hero.onGround = true;
  };
  return { world, hero, events, spawned, score, tick, lives: () => lives };
}

describe('knife while crouched', () => {
  test('a crouched hero knifes a close soldier and a close turret, and stays crouched', () => {
    for (const enemy of [createSoldier(7, 1), createTurret(7, 1)]) {
      const s = setup([enemy]);
      s.tick();
      expect(s.hero.crouching).toBe(true);
      expect(s.hero.h).toBe(CROUCH_H);
      expect(enemy.alive).toBe(false);
      expect(s.spawned).toEqual([]);
      expect(s.events.filter((e) => e.type === 'knife').length).toBe(1);
      expect(s.lives()).toBe(3);
    }
  });

  test('with shoot still held, the crouched gun fires after the swing', () => {
    const s = setup([createSoldier(7, 1)]);
    for (let i = 0; i < 20; i++) s.tick();
    expect(s.spawned.length).toBeGreaterThan(0);
    expect(s.spawned[0].y!).toBeCloseTo(1.5, 1);
  });

  test('every hero has a crouched swing with four different frames', () => {
    for (const id of HERO_IDS) {
      const frames = buildPlayerTorsoFrames(id).crouchKnife;
      expect(frames.length).toBe(4);
      expect(new Set(frames.map((f) => JSON.stringify([...f.data]))).size).toBe(4);
    }
  });
});

describe('crouch on real ground', () => {
  /** Ticks with a real terrain entity, no hand-set landing. */
  function ground() {
    const hero = createPlayer(5, 1);
    const entities: Entity[] = [hero, createGround({ x: 0, y: 0, width: 40, height: 1 } as any)];
    const world: World = {
      entities,
      actions: { left: false, right: false, up: false, down: false, jump: false, shoot: false, grenade: false },
      spawn() {}, kill: (e) => { e.alive = false; }, emit() {}, camera: { x: 0 },
    };
    const ctx = { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} };
    const tick = () => { hero.update(16, world); processCollisions(world, ctx); };
    for (let i = 0; i < 5; i++) tick();
    return { hero, world, entities, tick, ctx };
  }

  test('down crouches on every tick, and release stands up', () => {
    const { hero, world, tick } = ground();
    world.actions.down = true;
    for (let i = 0; i < 20; i++) { tick(); expect(hero.crouching).toBe(true); }
    world.actions.down = false;
    tick();
    expect(hero.crouching).toBe(false);
    expect(hero.h).toBe(2);
  });

  test('a fling with stale onGround never crouches in the air, not even where vy is 0', () => {
    const { hero, world, tick } = ground();
    world.actions.down = true;
    hero.y = 4;
    hero.vy = 0.48 * 10; // reaches exactly 0 at the top
    hero.onGround = true;
    let top = false;
    for (let i = 0; i < 14; i++) {
      hero.vy = Math.round(hero.vy * 100) / 100;
      if (hero.vy === 0) top = true;
      tick();
      expect(hero.crouching).toBe(false);
    }
    expect(top).toBe(true);
  });

  test('aim up during a swing ends it and fires the gun', () => {
    const s = setup([createSoldier(7, 1)]);
    s.tick();
    expect(s.hero.knifeMs).toBeGreaterThan(0);
    s.world.actions.down = false;
    s.world.actions.up = true;
    s.tick();
    expect(s.hero.knifeMs).toBe(0);
    expect(s.spawned.length).toBe(1);
  });

  test('boss: the first phase shot passes over a crouch, the last phase shot hits it', () => {
    for (const [pattern, hit] of [['slow', false], ['rush', true]] as const) {
      const { hero, world, tick, entities } = ground();
      world.actions.down = true;
      tick();
      const boss = createBoss(12, 1, 100, () => {}) as any;
      const shots: any[] = [];
      boss._firePattern(pattern, { ...world, spawn: (t: any) => { shots.push(t); } });
      const left = shots.find((t) => t.vx < 0);
      const b = createBullet('bullet-enemy', hero.x + 0.2, left.y, left.vx, 0);
      b.h = left.h;
      entities.push(b);
      processCollisions(world, { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} });
      expect(hero.invincible).toBe(hit);
    }
  });
});
