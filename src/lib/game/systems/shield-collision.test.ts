import { test, expect, describe } from 'bun:test';
import { processCollisions, type CollisionContext } from './collision.js';
import { createShieldSoldier } from '../entities/shield-soldier.js';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';

/** A shield soldier that already looks right (in the game the first tick turns him to the hero). */
function lookingRight(x: number, y: number) {
  const s = createShieldSoldier(x, y);
  s.facingRight = true;
  s.awake = true;
  return s;
}

function hero(x: number): Entity {
  return { id: 900, type: 'player', x, y: 1, vx: 0, vy: 0, w: 0.8, h: 1.8, alive: true, mesh: null, update() {} } as Entity;
}

function bullet(x: number, vx: number, vy = 0, extra: Partial<Entity> = {}): Entity {
  return { id: 901, type: 'bullet-player', x, y: 1.6, vx, vy, w: 0.4, h: 0.15, alive: true, mesh: null, update() {}, ...extra } as Entity;
}

function setup(entities: Entity[]) {
  const events: GameEvent[] = [];
  let score = 0;
  const world: World = {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn: () => {},
    kill: (e) => { e.alive = false; },
    emit: (ev) => { events.push(ev); },
    camera: { x: 0 },
  };
  const ctx: CollisionContext = {
    score: 0,
    lives: 3,
    onScoreChange: (p) => { score += p; },
    onLivesChange: () => {},
    onGameOver: () => {},
  };
  return { world, ctx, events, score: () => score };
}

describe('shield collision', () => {
  test('a front bullet is blocked: dies, one shield-hit event, no points, soldier alive', () => {
    const s = lookingRight(50, 1);
    const b = bullet(50.9, -10);
    const { world, ctx, events, score } = setup([s, b]);
    processCollisions(world, ctx);
    expect(b.alive).toBe(false);
    expect(s.alive).toBe(true);
    expect(events.filter((e) => e.type === 'shield-hit')).toHaveLength(1);
    expect(events.some((e) => e.type === 'enemy-death')).toBe(false);
    expect(score()).toBe(0);
    expect(s.shieldHitMs).toBe(120);
  });

  test('the same block works with the bullet first in the list', () => {
    const s = lookingRight(50, 1);
    const b = bullet(50.9, -10);
    const { world, ctx, events } = setup([b, s]);
    processCollisions(world, ctx);
    expect(events.filter((e) => e.type === 'shield-hit')).toHaveLength(1);
    expect(s.alive).toBe(true);
  });

  test('a shot from behind kills him and scores 300', () => {
    const s = lookingRight(50, 1);
    const b = bullet(50.2, 10);
    const { world, ctx, events, score } = setup([s, b]);
    processCollisions(world, ctx);
    expect(s.alive).toBe(false);
    expect(events.some((e) => e.type === 'enemy-death')).toBe(true);
    expect(score()).toBe(300);
  });

  test('a front bullet kills him while he recovers (shield down)', () => {
    const s = lookingRight(50, 1);
    s.shieldState = 'recover';
    s.shieldUp = false;
    const b = bullet(50.9, -10);
    const { world, ctx, score } = setup([s, b]);
    processCollisions(world, ctx);
    expect(s.alive).toBe(false);
    expect(score()).toBe(300);
  });

  test('a rocket kills him from the front even with the shield up', () => {
    const s = lookingRight(50, 1);
    const rocket = bullet(50.9, -4, 0, { blast: { radius: 3, damage: 60 } as never, w: 0.4, h: 0.3 });
    const { world, ctx } = setup([s, rocket]);
    processCollisions(world, ctx);
    expect(s.alive).toBe(false);
  });

  test('a vertical bullet from above is not blocked and kills him', () => {
    const s = lookingRight(50, 1);
    const b = bullet(50.2, 0, -10, { y: 2.4 });
    const { world, ctx, events } = setup([s, b]);
    processCollisions(world, ctx);
    expect(s.alive).toBe(false);
    expect(events.some((e) => e.type === 'shield-hit')).toBe(false);
  });

  test('the hero touching him still costs a life (body contact is unchanged)', () => {
    const s = lookingRight(50, 1);
    const h = hero(50.4);
    const { world, ctx, events } = setup([s, h]);
    processCollisions(world, ctx);
    expect(events.some((e) => e.type === 'player-hit')).toBe(true);
  });
});
