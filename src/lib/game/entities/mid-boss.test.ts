import { test, expect, describe } from 'bun:test';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';
import {
  createMidBoss,
  APPROACH_MIN_MS,
  APPROACH_MAX_MS,
  APPROACH_GAP,
  APPROACH_SPEED,
  WINDUP_MS,
  RECOVER_MS,
  CHARGE_SPEED,
  CHARGE_MAX_MS,
  BURST_COUNT,
  BURST_INTERVAL_MS,
  BURST_SHOT_Y,
  BURST_BULLET_SPEED,
  MORTAR_SECOND_GAP,
} from './mid-boss.js';
import { MID_BOSSES, MID_BOSS_W, MID_BOSS_H } from '../mid-bosses.js';
import { createPlayer } from './player.js';
import { createBullet } from './bullet.js';
import { createEnemyGrenade } from './enemy-grenade.js';
import { createGround } from './terrain.js';
import { createActionMap } from '../systems/input.js';
import { processCollisions, type CollisionContext } from '../systems/collision.js';
import { createGrenade } from './grenade.js';

const DT = 16;

interface Harness {
  world: World;
  events: GameEvent[];
  spawned: Array<Partial<Entity> & { type: Entity['type'] }>;
  spawnedAt: Array<{ ms: number; template: Partial<Entity> & { type: Entity['type'] } }>;
  ctx: CollisionContext;
  lives: number;
  hits: number;
  ms: number;
  step(ms?: number): void;
}

function harness(entities: Entity[], opts: { arena?: { left: number; right: number } | null; ground?: boolean } = {}): Harness {
  const actions = createActionMap();
  if (opts.ground) entities.unshift(createGround({ x: 0, width: 60, y: 0, height: 1 }));
  const events: GameEvent[] = [];
  const spawned: Array<Partial<Entity> & { type: Entity['type'] }> = [];
  const spawnedAt: Harness['spawnedAt'] = [];
  let ms = 0;
  const h: Harness = {
    events, spawned, spawnedAt, lives: 3, hits: 0, ms,
    world: {
      entities,
      actions,
      spawn(t) {
        spawned.push(t);
        spawnedAt.push({ ms, template: t });
        if (t.type === 'bullet-enemy') {
          entities.push(createBullet('bullet-enemy', t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h));
        } else if (t.type === 'grenade-enemy') {
          entities.push(createEnemyGrenade(t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.landY ?? t.y ?? 0));
        }
      },
      kill(e) { e.alive = false; },
      emit(e) { events.push(e); if ((e as GameEvent).type === 'player-hit') h.hits++; },
      camera: { x: 0 },
      arena: opts.arena ?? null,
    },
    ctx: {
      score: 0, lives: 3,
      onScoreChange() {},
      onLivesChange(n) { h.lives = n; h.ctx.lives = n; },
      onGameOver() {},
    },
    step(dt = DT) {
      ms += dt;
      h.ms = ms;
      for (const e of entities) if (e.alive) e.update(dt, h.world);
      processCollisions(h.world, h.ctx);
    },
  };
  return h;
}

/** Force a mid-boss to the end of its wind-up for a given attack. */
function armAttack(mid: ReturnType<typeof createMidBoss>, attack: 'charge' | 'mortar' | 'burst', facingRight = true): void {
  mid.midState = 'windup';
  mid.attack = attack;
  mid.stateMs = WINDUP_MS;
  mid.facingRight = facingRight;
  mid.telegraph = true;
}

function heroAt(cx: number, y = 1) {
  return createPlayer(cx - 0.5, y);
}

describe('mid-boss data and hitbox', () => {
  test('kinds have names, hp and ordered attacks', () => {
    expect(MID_BOSSES.celeng.name).toBe('CELENG');
    expect(MID_BOSSES.celeng.hp).toBe(240);
    expect([...MID_BOSSES.celeng.attacks]).toEqual(['charge', 'mortar']);
    expect(MID_BOSSES.bajaj.name).toBe('BAJAJ');
    expect(MID_BOSSES.bajaj.hp).toBe(320);
    expect([...MID_BOSSES.bajaj.attacks]).toEqual(['charge', 'burst']);
  });

  test('both kinds use the 2.6 x 2.0 box and hp values', () => {
    for (const kind of ['celeng', 'bajaj'] as const) {
      const m = createMidBoss(10, 1, kind);
      expect(m.type).toBe('boss');
      expect(m.midBoss).toBe(kind);
      expect(m.w).toBe(MID_BOSS_W);
      expect(m.h).toBe(MID_BOSS_H);
      expect(m.hp).toBe(MID_BOSSES[kind].hp);
      expect(m.hpMax).toBe(MID_BOSSES[kind].hp);
      expect(m.phase).toBe(1);
    }
  });

  test('phase is 1 above half hp and 2 at or below', () => {
    const m = createMidBoss(10, 1, 'celeng');
    const h = harness([m, heroAt(4)]);
    m.hp = m.hpMax / 2 + 1;
    h.step();
    expect(m.phase).toBe(1);
    m.hp = m.hpMax / 2;
    h.step();
    expect(m.phase).toBe(2);
  });
});

describe('mid-boss state timing and attack order', () => {
  test('celeng: approach >= 1000ms, windup 700ms telegraphed, attack, recover 800ms, then next attack', () => {
    const mid = createMidBoss(20, 1, 'celeng');
    const hero = heroAt(13.8); // centre distance ~7
    const h = harness([mid, hero], { arena: { left: 0, right: 60 } });
    const transitions: Array<{ state: string; ms: number; attack?: string }> = [];
    let last = mid.midState;
    let sawWindup1 = false;
    let sawMortarWindup = false;
    for (let i = 0; i < 600 && !sawMortarWindup; i++) {
      h.step();
      if (mid.midState !== last) {
        transitions.push({ state: mid.midState, ms: h.ms, attack: mid.attack });
        last = mid.midState;
      }
      if (mid.midState === 'windup' && !sawWindup1) {
        sawWindup1 = true;
        expect(mid.attack).toBe('charge');
        expect(mid.telegraph).toBe(true);
        expect(h.ms).toBeGreaterThanOrEqual(APPROACH_MIN_MS);
        expect(h.ms).toBeLessThanOrEqual(APPROACH_MIN_MS + DT);
      }
      if (mid.midState === 'windup' && mid.attack === 'mortar') {
        sawMortarWindup = true;
        expect(mid.telegraph).toBe(true);
        expect(h.ms).toBeGreaterThanOrEqual(APPROACH_MIN_MS + WINDUP_MS + 1000 + RECOVER_MS + APPROACH_MIN_MS - 32);
      }
    }
    expect(sawWindup1).toBe(true);
    expect(sawMortarWindup).toBe(true);
    // find windup->attack and attack->recover and recover->approach
    const firstAttack = transitions.findIndex((t) => t.state === 'attack' && t.attack === 'charge');
    expect(firstAttack).toBeGreaterThan(0);
    const windupAt = transitions[firstAttack - 1];
    expect(windupAt.state).toBe('windup');
    expect(transitions[firstAttack].ms - windupAt.ms).toBeGreaterThanOrEqual(WINDUP_MS - DT);
    expect(transitions[firstAttack].ms - windupAt.ms).toBeLessThanOrEqual(WINDUP_MS + DT);
    const recoverAt = transitions.slice(firstAttack + 1).find((t) => t.state === 'recover');
    expect(recoverAt).toBeDefined();
    expect(recoverAt!.ms - transitions[firstAttack].ms).toBeGreaterThanOrEqual(CHARGE_MAX_MS - DT);
    expect(recoverAt!.ms - transitions[firstAttack].ms).toBeLessThanOrEqual(CHARGE_MAX_MS + DT);
    const approachAt = transitions.slice(transitions.indexOf(recoverAt!)).find((t) => t.state === 'approach');
    expect(approachAt).toBeDefined();
    expect(approachAt!.ms - recoverAt!.ms).toBeGreaterThanOrEqual(RECOVER_MS - DT);
    expect(approachAt!.ms - recoverAt!.ms).toBeLessThanOrEqual(RECOVER_MS + DT);
    expect(approachAt!.attack).toBeUndefined();
  });

  test('bajaj uses charge then burst', () => {
    const mid = createMidBoss(20, 1, 'bajaj');
    const hero = heroAt(13.8);
    const h = harness([mid, hero], { arena: { left: 0, right: 60 } });
    const seen: string[] = [];
    for (let i = 0; i < 800; i++) {
      h.step();
      if (mid.midState === 'windup' && mid.attack && seen[seen.length - 1] !== mid.attack + '@windup') {
        seen.push(mid.attack + '@windup');
      }
      if (seen.includes('burst@windup')) break;
    }
    expect(seen).toEqual(['charge@windup', 'burst@windup']);
  });

  test('no live hero: stands still and does not attack', () => {
    const mid = createMidBoss(20, 1, 'celeng');
    const h = harness([mid], { arena: { left: 0, right: 60 } });
    for (let i = 0; i < 250; i++) h.step();
    expect(mid.x).toBe(20);
    expect(mid.midState).toBe('approach');
    expect(mid.telegraph).toBe(false);
    expect(h.spawned).toEqual([]);
    expect(h.events).toEqual([]);
  });
});

describe('charge attack', () => {
  test('runs at 10 u/s in the frozen facing direction and stops at the arena wall', () => {
    const mid = createMidBoss(5, 1, 'celeng');
    const hero = heroAt(20);
    const h = harness([mid, hero], { arena: { left: 0, right: 10 } });
    armAttack(mid, 'charge', true);
    h.step(); // wind-up ends -> attack starts
    expect(mid.midState).toBe('attack');
    expect(mid.vx).toBe(CHARGE_SPEED);
    let reachedWall = false;
    for (let i = 0; i < 100; i++) {
      h.step();
      if (mid.midState === 'recover') { reachedWall = true; break; }
    }
    expect(reachedWall).toBe(true);
    expect(mid.x).toBeCloseTo(10 - MID_BOSS_W, 6);
    expect(mid.vx).toBe(0);
  });

  test('stops after at most 1100 ms even with open space', () => {
    const mid = createMidBoss(2, 1, 'celeng');
    const hero = heroAt(40);
    const h = harness([mid, hero], { arena: { left: 0, right: 100 } });
    armAttack(mid, 'charge', true);
    h.step();
    let ticks = 0;
    while (mid.midState === 'attack' && ticks < 200) { h.step(); ticks++; }
    expect(mid.midState).toBe('recover');
    expect(ticks * DT).toBeGreaterThanOrEqual(CHARGE_MAX_MS - DT);
    expect(ticks * DT).toBeLessThanOrEqual(CHARGE_MAX_MS + DT);
    expect(mid.x).toBeCloseTo(2 + CHARGE_MAX_MS / 1000 * CHARGE_SPEED, 0);
  });
});

describe('mortar attack', () => {
  test('spawns two enemy grenades at the hero feet and +3.5 in facing, emits enemy-throw once, clamps to arena', () => {
    const mid = createMidBoss(5, 1, 'celeng');
    const hero = heroAt(28); // near the right wall
    const h = harness([mid, hero], { arena: { left: 0, right: 30 } });
    armAttack(mid, 'mortar', true);
    h.step(); // wind-up ends and fires
    const throws = h.events.filter((e) => e.type === 'enemy-throw');
    expect(throws).toHaveLength(1);
    const grenades = h.spawned.filter((t) => t.type === 'grenade-enemy');
    expect(grenades).toHaveLength(2);
    for (const g of grenades) expect(g.landY).toBe(1);
    // both have upward launch and target x values: hero centre, clamped +3.5
    expect(grenades.every((g) => (g.vy ?? 0) > 0)).toBe(true);
    const g1 = (h.world.entities.find((e) => e.type === 'grenade-enemy')) as Entity;
    const all = h.world.entities.filter((e) => e.type === 'grenade-enemy') as Entity[];
    expect(all).toHaveLength(2);
    void g1;
    const targets = grenades.map((g) => {
      const centreStartX = (g.x ?? 0) + 0.2;
      const landX = centreStartX + (g.vx ?? 0) * 1.1;
      return landX;
    });
    expect(targets[0]).toBeCloseTo(28, 0);
    expect(targets[1]).toBeCloseTo(29.8, 1); // 28 + 3.5 clamped inside arena right - 0.2
  });

  test('a hero who stands still is hit; a hero who walks away is not', () => {
    for (const walk of [false, true]) {
      const mid = createMidBoss(5, 1, 'celeng');
      const hero = heroAt(28);
      const h = harness([mid, hero], { arena: { left: 0, right: 40 }, ground: true });
      armAttack(mid, 'mortar', true);
      h.step();
      if (walk) h.world.actions.left = true;
      for (let i = 0; i < 100; i++) h.step();
      if (walk) {
        expect(h.lives).toBe(3);
        expect(h.hits).toBe(0);
      } else {
        expect(h.lives).toBe(2);
        expect(h.hits).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('burst attack', () => {
  test('fires three horizontal bullets 180 ms apart at 1.5 above the feet, speed 10', () => {
    const mid = createMidBoss(2, 1, 'bajaj');
    const hero = heroAt(10);
    const h = harness([mid, hero], { arena: { left: 0, right: 40 } });
    armAttack(mid, 'burst', true);
    h.step(); // wind-up ends -> attack starts, first shot
    const firstAt = h.ms;
    for (let i = 0; i < 60; i++) h.step();
    const bullets = h.spawnedAt.filter((s) => s.template.type === 'bullet-enemy');
    expect(bullets).toHaveLength(BURST_COUNT);
    for (const b of bullets) {
      expect(b.template.y).toBeCloseTo(mid.y + BURST_SHOT_Y, 6);
      expect(b.template.vy).toBe(0);
      expect(b.template.vx).toBe(BURST_BULLET_SPEED);
    }
    expect(bullets[1].ms - firstAt).toBeGreaterThanOrEqual(BURST_INTERVAL_MS - DT);
    expect(bullets[1].ms - firstAt).toBeLessThanOrEqual(BURST_INTERVAL_MS + DT);
    expect(bullets[2].ms - firstAt).toBeGreaterThanOrEqual(2 * BURST_INTERVAL_MS - DT);
    expect(bullets[2].ms - firstAt).toBeLessThanOrEqual(2 * BURST_INTERVAL_MS + DT);
  });

  test('a standing hero is hit; a crouched hero is safe', () => {
    for (const crouch of [false, true]) {
      const mid = createMidBoss(2, 1, 'bajaj');
      const hero = heroAt(6);
      const h = harness([mid, hero], { arena: { left: 0, right: 40 }, ground: true });
      armAttack(mid, 'burst', true);
      if (crouch) h.world.actions.down = true;
      h.step();
      for (let i = 0; i < 80; i++) h.step();
      if (crouch) {
        expect(hero.crouching).toBe(true);
        expect(hero.h).toBeCloseTo(1.2, 6);
        expect(h.lives).toBe(3);
        expect(h.hits).toBe(0);
      } else {
        expect(h.lives).toBe(2);
        expect(h.hits).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('charge avoidability with the real player', () => {
  test('a standing hero is hit; a jumping hero clears the charge', () => {
    for (const jump of [false, true]) {
      const mid = createMidBoss(0, 1, 'celeng');
      const hero = heroAt(9);
      const h = harness([mid, hero], { arena: { left: 0, right: 30 }, ground: true });
      armAttack(mid, 'charge', true);
      h.step(); // attack starts
      let jumped = false;
      for (let i = 0; i < 90; i++) {
        if (jump && !jumped && mid.x >= 3) {
          h.world.actions.jump = true;
          jumped = true;
        } else {
          h.world.actions.jump = false;
        }
        h.step();
        if (h.lives < 3) break;
      }
      if (jump) {
        expect(jumped).toBe(true);
        expect(h.lives).toBe(3);
        expect(h.hits).toBe(0);
      } else {
        expect(h.lives).toBe(2);
        expect(h.hits).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('mid-boss hit by grenade', () => {
  test('grenade detonating near a mid-boss hurts it for 50 once', () => {
    const mid = createMidBoss(10, 1, 'celeng');
    const hero = heroAt(2);
    const h = harness([mid, hero], { arena: { left: 0, right: 40 } });
    const g = createGrenade(10, 1, 0, 0);
    g.fuse = 1;
    h.world.entities.push(g);
    h.step();
    expect(g.alive).toBe(false);
    expect(mid.hp).toBe(mid.hpMax - 50);
    expect(mid.alive).toBe(true);
    h.step();
    expect(mid.hp).toBe(mid.hpMax - 50);
  });
});

describe('mid-boss approach', () => {
  test('moves toward a gap of about 7 and stands still in the dead zone without jitter', () => {
    const mid = createMidBoss(12, 1, 'celeng');
    const hero = heroAt(4);
    const h = harness([mid, hero], { arena: { left: 0, right: 40 } });
    const start = mid.x;
    let stoppedAt = -1;
    let xAtRest: number | undefined;
    for (let i = 0; i < Math.floor(APPROACH_MIN_MS / DT); i++) {
      h.step();
      expect(mid.midState).toBe('approach');
      if (mid.vx === 0) {
        if (stoppedAt < 0) { stoppedAt = i; xAtRest = mid.x; }
        else expect(mid.x).toBe(xAtRest!);
      }
    }
    expect(stoppedAt).toBeGreaterThanOrEqual(0);
    expect(mid.x).toBeLessThan(start);
    expect(mid.vx).toBe(0);
    expect(mid.midState).toBe('approach');
    const gap = Math.abs((mid.x + mid.w / 2) - (hero.x + hero.w / 2));
    expect(gap).toBeGreaterThanOrEqual(APPROACH_GAP - 0.6);
    expect(gap).toBeLessThanOrEqual(APPROACH_GAP + 0.6);
  });
});

describe('mid-boss: a hero who crowds it against a wall', () => {
  test('still gets a warned attack', () => {
    const mid = createMidBoss(40 - MID_BOSS_W, 1, 'celeng');
    const h = harness([heroAt(40 - MID_BOSS_W - 2), mid], { arena: { left: 0, right: 40 }, ground: true });
    let warnedAt = -1;
    while (h.ms < 4000 && warnedAt < 0) {
      h.step();
      mid.x = Math.min(mid.x, 40 - MID_BOSS_W); // game.ts holds it inside the arena
      if (mid.telegraph) warnedAt = h.ms;
    }
    expect(warnedAt).toBeGreaterThanOrEqual(APPROACH_MAX_MS);
    expect(warnedAt).toBeLessThanOrEqual(APPROACH_MAX_MS + DT);
  });
});
