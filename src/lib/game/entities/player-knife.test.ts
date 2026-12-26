import { test, expect, describe } from 'bun:test';
import { createPlayer, type PlayerEntity } from './player.js';
import { createActionMap } from '../systems/input.js';
import { processCollisions } from '../systems/collision.js';
import { KNIFE_MS, KNIFE_COOLDOWN_MS, KNIFE_POINTS_FACTOR } from '../systems/knife.js';
import { WEAPONS } from '../weapons.js';
import type { Entity, World } from '../types.js';

const DT = 1000 / 60;

interface Harness {
  world: World;
  entities: Entity[];
  bullets(): Entity[];
  events: any[];
  score: { value: number };
  ctx: Parameters<typeof processCollisions>[1];
}

/** A world with the given entities. Bullets the player spawns are added to the entity list. */
function harness(entities: Entity[]): Harness {
  const events: any[] = [];
  const score = { value: 0 };
  const world: World = {
    entities,
    actions: createActionMap(),
    spawn(t) {
      if (t.type === 'bullet-player') {
        entities.push({
          id: Math.random(), type: 'bullet-player', x: t.x ?? 0, y: t.y ?? 0, vx: t.vx ?? 0, vy: t.vy ?? 0,
          w: t.w ?? 0.4, h: t.h ?? 0.15, alive: true, mesh: null, update: () => {},
          damage: t.damage, weapon: t.weapon, range: t.range, blast: t.blast,
        });
      }
    },
    kill(e) { e.alive = false; },
    emit(ev) { events.push(ev); },
    camera: { x: 0 },
  };
  const ctx = {
    score: 0,
    lives: 3,
    onScoreChange(p: number) { score.value += p; },
    onLivesChange() {},
    onGameOver() {},
  };
  return {
    world,
    entities,
    bullets: () => entities.filter((e) => e.type === 'bullet-player'),
    events,
    score,
    ctx,
  };
}

/** The hero at x 0 (w 1, h 2), facing right, on the ground. */
function heroAt(x = 0): PlayerEntity {
  const p = createPlayer(x, 0);
  p.onGround = true;
  return p;
}

function soldierAt(x: number, y = 0): Entity {
  return { id: Math.random(), type: 'enemy-soldier', x, y, vx: 0, vy: 0, w: 1, h: 2, alive: true, mesh: null, update: () => {} };
}

/** Run one player update tick with the current actions. */
function tick(p: PlayerEntity, h: Harness, ms = DT): void {
  p.update(ms, h.world);
}

describe('knife vs gun choice', () => {
  test('shoot with the enemy far away fires the gun', () => {
    const p = heroAt();
    const h = harness([p, soldierAt(10)]);
    h.world.actions.shoot = true;
    tick(p, h);
    expect(h.bullets().length).toBeGreaterThan(0);
    expect(h.events.some((e) => e.type === 'knife')).toBe(false);
  });

  test('shoot with the enemy near swings the knife, fires no bullet and spends no ammo', () => {
    const p = heroAt();
    p.weapon = 'machinegun';
    p.ammo = 20;
    const h = harness([p, soldierAt(1.5)]);
    h.world.actions.shoot = true;
    tick(p, h);
    expect(h.bullets().length).toBe(0);
    expect(p.ammo).toBe(20);
    expect(p.knifeMs).toBe(KNIFE_MS);
    expect(p.knifeCooldown).toBe(KNIFE_COOLDOWN_MS);
    expect(p.knifeStrike).toBe(true);
    const knife = h.events.find((e) => e.type === 'knife');
    expect(knife.type).toBe('knife');
    expect(knife.x).toBe(1);
    expect(knife.y).toBeCloseTo(1, 1); // gravity has moved the hero a fraction of a unit this tick
  });

  test('the knife event sits at the front edge of a hero facing left', () => {
    const p = heroAt();
    p.facingRight = false;
    const h = harness([p, soldierAt(-1.5 - 1)]);
    h.world.actions.shoot = true;
    tick(p, h);
    const knife = h.events.find((e) => e.type === 'knife');
    expect(knife.x).toBe(0);
    expect(knife.y).toBeCloseTo(1, 1);
  });

  test('a finished swing with the enemy dead fires the gun again without releasing shoot', () => {
    const p = heroAt();
    const enemy = soldierAt(1.5);
    const h = harness([p, enemy]);
    h.world.actions.shoot = true;
    tick(p, h); // swing starts
    enemy.alive = false; // the strike killed it
    let firstBulletTick = -1;
    for (let k = 1; k <= 30; k++) {
      tick(p, h);
      if (firstBulletTick < 0 && h.bullets().length > 0) firstBulletTick = k;
    }
    expect(firstBulletTick).toBeGreaterThan(0);
    // the gun waits out the swing: no bullet before knifeMs has run out
    expect(firstBulletTick * DT).toBeGreaterThanOrEqual(KNIFE_MS - DT);
  });

  test('during a swing with no enemy in reach the gun does not fire', () => {
    const p = heroAt();
    const enemy = soldierAt(1.5);
    const h = harness([p, enemy]);
    h.world.actions.shoot = true;
    tick(p, h);
    enemy.alive = false;
    tick(p, h);
    tick(p, h);
    expect(h.bullets().length).toBe(0);
  });

  test('the knife works while the rocket cooldown runs (the gun cooldown does not block it)', () => {
    const p = heroAt();
    p.weapon = 'rocket';
    p.ammo = 5;
    p.bulletCooldown = WEAPONS.rocket.cooldownMs;
    const h = harness([p, soldierAt(1.5)]);
    h.world.actions.shoot = true;
    tick(p, h);
    expect(h.events.some((e) => e.type === 'knife')).toBe(true);
    expect(p.ammo).toBe(5);
    expect(h.bullets().length).toBe(0);
  });

  test('aim up always uses the gun, even with an enemy in reach', () => {
    const p = heroAt();
    const h = harness([p, soldierAt(1.5)]);
    h.world.actions.shoot = true;
    h.world.actions.up = true;
    tick(p, h);
    expect(h.bullets().length).toBeGreaterThan(0);
    expect(h.events.some((e) => e.type === 'knife')).toBe(false);
    expect(p.knifeMs).toBe(0);
  });

  test('knife also works in the air and while running', () => {
    const p = heroAt();
    p.onGround = false;
    p.vx = 8;
    const h = harness([p, soldierAt(p.x + p.w + 0.5)]);
    h.world.actions.shoot = true;
    h.world.actions.right = true;
    tick(p, h);
    expect(h.events.some((e) => e.type === 'knife')).toBe(true);
    expect(h.bullets().length).toBe(0);
  });

  test('a new swing waits for the cooldown, and no gun fires meanwhile', () => {
    const p = heroAt();
    const enemy = soldierAt(1.5);
    const h = harness([p, enemy]);
    h.world.actions.shoot = true;
    tick(p, h);
    const knives = () => h.events.filter((e) => e.type === 'knife').length;
    expect(knives()).toBe(1);
    // the enemy stays in reach: no second swing before the cooldown, and still no bullet
    for (let k = 0; k < 10; k++) tick(p, h);
    expect(knives()).toBe(1);
    expect(h.bullets().length).toBe(0);
  });
});

describe('knife strike in processCollisions', () => {
  test('a knife kill is worth KNIFE_POINTS_FACTOR times the enemy points, and emits one enemy-death', () => {
    const p = heroAt();
    const a = soldierAt(1.5);
    const b = soldierAt(2.2);
    const h = harness([p, a, b]);
    h.world.actions.shoot = true;
    tick(p, h);
    processCollisions(h.world, h.ctx);
    expect(a.alive).toBe(false);
    expect(b.alive).toBe(false);
    // soldier base points are 100
    expect(h.score.value).toBe(100 * KNIFE_POINTS_FACTOR * 2);
    expect(h.events.filter((e) => e.type === 'enemy-death').length).toBe(2);
  });

  test('a gun kill is still worth the normal points', () => {
    const p = heroAt();
    const s = soldierAt(10);
    const h = harness([p, s]);
    // a bullet that overlaps the soldier
    h.entities.push({ id: Math.random(), type: 'bullet-player', x: 10, y: 0.5, vx: 0, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update: () => {} });
    processCollisions(h.world, h.ctx);
    expect(h.score.value).toBe(100);
  });

  test('the hero is not hurt in the strike tick by the enemy it knifes', () => {
    const p = heroAt();
    // overlapping the hero's body: a touch would hurt, but the strike kills it first
    const s = soldierAt(0.8);
    let lives = 3;
    const h = harness([p, s]);
    h.world.actions.shoot = true;
    tick(p, h);
    processCollisions(h.world, { ...h.ctx, onLivesChange(n: number) { lives = n; } });
    expect(s.alive).toBe(false);
    expect(lives).toBe(3);
    expect(h.events.some((e) => e.type === 'player-hit')).toBe(false);
    expect(p.invincible).toBe(false);
  });

  test('the strike is one tick only: a later collision pass does not knife again', () => {
    const p = heroAt();
    const first = soldierAt(1.5);
    const h = harness([p, first]);
    h.world.actions.shoot = true;
    tick(p, h);
    processCollisions(h.world, h.ctx);
    expect(first.alive).toBe(false);
    expect(p.knifeStrike).toBe(false);
    // a second soldier in reach, not touching the hero, survives a collision pass with no new swing
    const second = soldierAt(2.4);
    h.entities.push(second);
    processCollisions(h.world, h.ctx);
    expect(second.alive).toBe(true);
  });

  test('a dead hero does not strike', () => {
    const p = heroAt();
    p.knifeStrike = true;
    p.alive = false;
    const s = soldierAt(1.5);
    const h = harness([p, s]);
    processCollisions(h.world, h.ctx);
    expect(s.alive).toBe(true);
    expect(p.knifeStrike).toBe(true);
  });

  test('the knife timers count down in player.update', () => {
    const p = heroAt();
    const h = harness([p, soldierAt(1.5)]);
    h.world.actions.shoot = true;
    tick(p, h);
    h.world.actions.shoot = false;
    tick(p, h, 100);
    // the swing started in the first tick; the second tick counts 100 ms off both timers
    expect(p.knifeMs).toBeCloseTo(KNIFE_MS - 100, 5);
    expect(p.knifeCooldown).toBeCloseTo(KNIFE_COOLDOWN_MS - 100, 5);
  });
});
