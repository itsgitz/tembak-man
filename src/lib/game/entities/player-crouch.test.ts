import { test, expect, describe } from 'bun:test';
import { createPlayer, STAND_H, CROUCH_H, CROUCH_MUZZLE_Y } from './player.js';
import { createSoldier, createTurret } from './enemies.js';
import { overlaps, processCollisions, type CollisionContext } from '../systems/collision.js';
import { createActionMap } from '../systems/input.js';
import type { Entity, World } from '../types.js';

function makeWorld(entities: Entity[]) {
  const events: { type: string; x?: number; y?: number }[] = [];
  const world: World = {
    entities,
    actions: createActionMap(),
    spawn: (t) => { entities.push({ id: 0, alive: true, mesh: null, update() {}, vx: 0, vy: 0, w: 0.4, h: 0.15, x: 0, y: 0, ...t } as Entity); },
    kill: (e) => { e.alive = false; },
    emit: (e) => { events.push(e as { type: string }); },
    camera: { x: 0 },
  };
  return { world, events };
}

const ctx: CollisionContext = {
  score: 0, lives: 3,
  onScoreChange() {}, onLivesChange() {}, onGameOver() {},
};

/** One tick on the ground: landing sets vy to 0 on every ground tick. */
function groundTick(p: ReturnType<typeof createPlayer>, world: World, keys: Partial<World['actions']>): void {
  Object.assign(world.actions, { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false }, keys);
  p.onGround = true;
  p.vy = 0;
  p.update(16, world);
}

describe('crouch hitbox and movement', () => {
  test('holding down on the ground lowers the hitbox', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true });
    expect(p.crouching).toBe(true);
    expect(p.h).toBe(CROUCH_H);
  });

  test('releasing down stands the hero up again', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true });
    groundTick(p, world, {});
    expect(p.crouching).toBe(false);
    expect(p.h).toBe(STAND_H);
  });

  test('a crouched hero does not run', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true, right: true });
    expect(p.vx).toBe(0);
    expect(p.x).toBe(0);
  });

  test('a crouched hero turns with left and right, without moving', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(5, 0);
    groundTick(p, world, { down: true, left: true });
    expect(p.facingRight).toBe(false);
    expect(p.vx).toBe(0);
    groundTick(p, world, { down: true, right: true });
    expect(p.facingRight).toBe(true);
    expect(p.x).toBe(5);
  });

  test('down wins over up: no aim-up while crouched', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true, up: true });
    expect(p.aimUp).toBe(false);
  });

  test('in the air down does nothing: no hitbox change, no vx change', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(0, 3);
    p.onGround = false;
    p.vy = 4;
    Object.assign(world.actions, { right: true, down: true });
    p.update(16, world);
    expect(p.crouching).toBe(false);
    expect(p.h).toBe(STAND_H);
    expect(p.vx).toBe(8);
  });

  test('walked off a ledge (onGround stale, vy not 0): not crouched, moves normally', () => {
    const { world } = makeWorld([]);
    const p = createPlayer(0, 3);
    p.onGround = true; // stale
    p.vy = -2;
    Object.assign(world.actions, { right: true, down: true });
    p.update(16, world);
    expect(p.crouching).toBe(false);
    expect(p.h).toBe(STAND_H);
    expect(p.vx).toBe(8);
  });

  test('jump from a crouch stands the hero up and leaves the ground', () => {
    const { world, events } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true });
    groundTick(p, world, { down: true, jump: true });
    expect(p.vy).toBeGreaterThan(0);
    expect(p.onGround).toBe(false);
    expect(p.crouching).toBe(false);
    expect(p.h).toBe(STAND_H);
    expect(events.some((e) => e.type === 'jump')).toBe(true);
  });
});

describe('crouch muzzle heights', () => {
  test('a crouched horizontal shot leaves from CROUCH_MUZZLE_Y', () => {
    const { world, events } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true, shoot: true });
    const shot = events.find((e) => e.type === 'shoot');
    expect(shot?.y).toBeCloseTo(p.y + CROUCH_MUZZLE_Y, 9);
  });

  test('a standing shot leaves from y + 0.8', () => {
    const { world, events } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { shoot: true });
    expect(events.find((e) => e.type === 'shoot')?.y).toBeCloseTo(p.y + 0.8, 9);
  });

  test('a crouched grenade is thrown from y + 0.6', () => {
    const { world, events } = makeWorld([]);
    const p = createPlayer(0, 0);
    groundTick(p, world, { down: true, grenade: true });
    expect(events.find((e) => e.type === 'grenade-throw')?.y).toBeCloseTo(p.y + 0.6, 9);
  });
});

describe('soldier bullets against the crouch', () => {
  /** A soldier at x 5 fires at a hero whose origin is at heroX. Returns whether the hero was hit. */
  function soldierShot(heroCrouched: boolean): boolean {
    const soldier = createSoldier(5, 0);
    soldier.alert = true;
    soldier.shootTimer = 0;
    // hero at x 6.5: clear of the soldier's body (5..6), so only a bullet can hit
    const hero = createPlayer(6.5, 0);
    hero.onGround = true;
    hero.crouching = heroCrouched;
    hero.h = heroCrouched ? CROUCH_H : STAND_H;
    const { world, events } = makeWorld([soldier, hero]);
    soldier.update(16, world);
    const bullet = world.entities.find((e) => e.type === 'bullet-enemy')!;
    expect(bullet).toBeDefined();
    bullet.x = hero.x + 0.2; // the bullet has travelled to the hero
    processCollisions(world, ctx);
    return events.some((e) => e.type === 'player-hit');
  }

  test('a crouched hero is missed by a standing soldier bullet', () => {
    expect(soldierShot(true)).toBe(false);
  });

  test('a standing hero is hit by the same bullet', () => {
    expect(soldierShot(false)).toBe(true);
  });
});

describe('crouched shots still hit ground enemies', () => {
  test('a crouched bullet kills a soldier and a turret on the same ground', () => {
    // outside knife range, so the gun fires
    const soldier = createSoldier(6, 0);
    const turret = createTurret(8, 0);
    const hero = createPlayer(0, 0);
    const { world, events } = makeWorld([hero, soldier, turret]);
    groundTick(hero, world, { down: true, shoot: true });
    const bullet = world.entities.find((e) => e.type === 'bullet-player')!;
    expect(bullet).toBeDefined();
    bullet.x = soldier.x + 0.2; // travelled onto the soldier
    processCollisions(world, ctx);
    expect(soldier.alive).toBe(false);
    hero.bulletCooldown = 0;
    groundTick(hero, world, { down: true, shoot: true });
    const second = world.entities.find((e) => e.type === 'bullet-player' && e.alive)!;
    second.x = turret.x + 0.2;
    processCollisions(world, ctx);
    expect(turret.alive).toBe(false);
    expect(events.filter((e) => e.type === 'enemy-death').length).toBe(2);
  });

  test('the crouched bullet overlaps the soldier hitbox once it has travelled', () => {
    const soldier = createSoldier(6, 0);
    const hero = createPlayer(0, 0);
    const { world } = makeWorld([hero, soldier]);
    groundTick(hero, world, { down: true, shoot: true });
    const bullet = world.entities.find((e) => e.type === 'bullet-player')!;
    expect(overlaps(bullet, soldier)).toBe(false); // still at the muzzle
    bullet.x = soldier.x + 0.2;
    expect(overlaps(bullet, soldier)).toBe(true);
  });
});
