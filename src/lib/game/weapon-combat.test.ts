import { test, expect, describe } from 'bun:test';
import type { Entity, World } from './types.js';
import type { GameEvent } from './events.js';
import { createPlayer, type PlayerEntity } from './entities/player.js';
import { createBullet } from './entities/bullet.js';
import { processCollisions, type CollisionContext } from './systems/collision.js';
import { cullBulletsOutOfView } from './systems/view-cull.js';
import { WEAPON_IDS, WEAPONS } from './weapons.js';
import { BULLET_LOOK } from './render/factories/fx-mesh.js';

function e(type: Entity['type'], x: number, y: number, w = 1, h = 1): Entity {
  return { id: Math.random(), type, x, y, vx: 0, vy: 0, w, h, alive: true, mesh: null, update: () => {} };
}

/** A small world: spawns real bullets, records events, and records score and stage clear. */
function harness(entities: Entity[]) {
  const events: GameEvent[] = [];
  const scores: number[] = [];
  let stageClears = 0;
  const actions = { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false };
  const world: World = {
    entities,
    actions,
    spawn(t) {
      if (t.type !== 'bullet-player') return;
      entities.push(createBullet('bullet-player', t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h,
        { damage: t.damage, weapon: t.weapon, range: t.range, blast: t.blast }));
    },
    kill(ent) { ent.alive = false; },
    emit(ev) { events.push(ev); },
    camera: { x: 0 },
  };
  const ctx: CollisionContext = {
    score: 0,
    lives: 3,
    onScoreChange: (p) => scores.push(p),
    onLivesChange: () => {},
    onGameOver: () => {},
    onStageClear: () => { stageClears += 1; },
  };
  return {
    world, actions, events, scores, entities, ctx,
    get stageClears() { return stageClears; },
    collide() { processCollisions(world, ctx); },
    /** Move every live bullet by one frame, then resolve collisions. */
    frame(ms = 16) {
      for (const b of entities) if (b.alive && b.type === 'bullet-player') b.update(ms, world);
      processCollisions(world, ctx);
    },
  };
}

function player(weapon: PlayerEntity['weapon'], x = 0, y = 1): PlayerEntity {
  const p = createPlayer(x, y);
  p.weapon = weapon;
  p.ammo = 20;
  return p;
}

function rocket(x: number, y: number, vx = 15, vy = 0): Entity {
  const r = createBullet('bullet-player', x, y, vx, vy, 0.9, 0.35,
    { damage: 0, weapon: 'rocket', blast: { radius: 3, damage: 60 } });
  return r;
}

describe('shotgun', () => {
  test('one trigger pull makes five pellets and uses one round', () => {
    const h = harness([]);
    const p = player('shotgun');
    h.entities.push(p);
    h.actions.shoot = true;
    p.update(16, h.world);
    const pellets = h.entities.filter((x) => x.type === 'bullet-player');
    expect(pellets.length).toBe(5);
    expect(new Set(pellets.map((b) => b.weapon))).toEqual(new Set(['shotgun']));
    expect(p.ammo).toBe(19);
  });

  test('aimed up, the five pellets fly up in a fan', () => {
    const h = harness([]);
    const p = player('shotgun');
    h.entities.push(p);
    h.actions.shoot = true;
    h.actions.up = true;
    p.update(16, h.world);
    const pellets = h.entities.filter((x) => x.type === 'bullet-player');
    expect(pellets.length).toBe(5);
    for (const b of pellets) expect(b.vy).toBeGreaterThan(0);
    expect(new Set(pellets.map((b) => Math.round(b.vx * 10))).size).toBeGreaterThan(1);
  });

  test('a pellet is gone after its 9-unit range, so a target 12 units away is not hit', () => {
    const h = harness([]);
    const pellet = createBullet('bullet-player', 0, 0, 24, 0, 0.4, 0.15, { damage: 8, weapon: 'shotgun', range: 9 });
    h.entities.push(pellet);
    const target = e('enemy-soldier', 12, 0, 1, 1);
    h.entities.push(target);
    for (let i = 0; i < 60; i++) h.frame();
    expect(pellet.alive).toBe(false);
    expect(target.alive).toBe(true);
    expect(h.scores).toEqual([]);
  });

  test('two soldiers side by side in front both die from one shell', () => {
    const soldierA = e('enemy-soldier', 5, 0.2, 1, 1.5);
    const soldierB = e('enemy-soldier', 5, 1.7, 1, 1.5);
    const h = harness([soldierA, soldierB]);
    const p = player('shotgun', 0, 1);
    h.entities.push(p);
    h.actions.shoot = true;
    p.update(16, h.world);
    h.actions.shoot = false;
    for (let i = 0; i < 30; i++) h.frame();
    expect(soldierA.alive).toBe(false);
    expect(soldierB.alive).toBe(false);
    expect(h.scores).toEqual([100, 100]);
  });
});

describe('rocket', () => {
  test('one contact kills a cluster of enemies in the blast and scores each once', () => {
    const touched = e('enemy-soldier', 0.5, 0, 1, 1); // overlaps the rocket
    const near = e('enemy-soldier', 2, 0, 1, 1);
    const turret = e('enemy-turret', -2.5, 0, 1, 1);
    const far = e('enemy-soldier', 5, 0, 1, 1);
    const r = rocket(0, 0);
    const h = harness([r, touched, near, turret, far]);
    h.collide();
    expect(r.alive).toBe(false);
    expect(touched.alive).toBe(false);
    expect(near.alive).toBe(false);
    expect(turret.alive).toBe(false);
    expect(far.alive).toBe(true);
    expect(h.scores.sort((a, b) => a - b)).toEqual([100, 100, 200]);
    expect(h.events.filter((ev) => ev.type === 'enemy-death').length).toBe(3);
    expect(h.events).toContainEqual(expect.objectContaining({ type: 'explosion', kind: 'rocket' }));
    // a second pass changes nothing: each kill scores once
    h.collide();
    expect(h.scores.length).toBe(3);
  });

  test('the blast hits the boss for 60 once, and the boss is not killed', () => {
    const boss = { ...e('boss', 1, 0, 4, 3), hp: 200 } as Entity & { hp: number };
    const r = rocket(0.5, 0.5, 0, 0);
    const h = harness([r, boss]);
    h.collide();
    h.collide();
    expect(boss.hp).toBe(140);
    expect(boss.alive).toBe(true);
    expect(r.alive).toBe(false);
    expect(h.scores).toEqual([]);
  });

  for (const order of ['rocket first', 'boss first'] as const) {
    test(`a rocket that kills the boss scores it once and clears the stage once (${order})`, () => {
      const boss = { ...e('boss', 1, 0, 4, 3), hp: 60 } as Entity & { hp: number };
      const r = rocket(0.5, 0.5, 0, 0);
      const h = harness(order === 'rocket first' ? [r, boss] : [boss, r]);
      h.collide();
      h.collide();
      expect(boss.alive).toBe(false);
      expect(h.scores).toEqual([5000]);
      expect(h.stageClears).toBe(1);
      expect(h.events.filter((ev) => ev.type === 'enemy-death' && ev.kind === 'boss').length).toBe(1);
    });
  }

  test('the hero is not hurt by its own rocket blast', () => {
    const p = createPlayer(-1, 0); // hitbox x -1..0, inside the blast radius
    const near = e('enemy-soldier', 0.5, 0, 1, 1);
    const h = harness([rocket(0, 0), p, near]);
    h.collide();
    expect(near.alive).toBe(false);
    expect(p.alive).toBe(true);
    expect(p.invincible).toBeFalsy();
    expect(h.events.some((ev) => ev.type === 'player-hit')).toBe(false);
  });

  test('aimed up, a rocket kills a drone with its blast', () => {
    const drone = e('enemy-drone', 1, 6, 1, 1);
    const p = player('rocket', 0, 1);
    const h = harness([drone]);
    h.entities.push(p);
    h.actions.shoot = true;
    h.actions.up = true;
    p.update(16, h.world);
    h.actions.shoot = false;
    for (let i = 0; i < 60; i++) h.frame();
    expect(drone.alive).toBe(false);
    expect(h.scores).toEqual([150]);
  });

  test('aimed up, a shotgun shell kills a drone above the player', () => {
    const drone = e('enemy-drone', 1, 6, 1, 1);
    const p = player('shotgun', 0, 1);
    const h = harness([drone]);
    h.entities.push(p);
    h.actions.shoot = true;
    h.actions.up = true;
    p.update(16, h.world);
    h.actions.shoot = false;
    for (let i = 0; i < 60; i++) h.frame();
    expect(drone.alive).toBe(false);
  });
});

describe('weapon fire rate and pool', () => {
  test('long fire keeps live player bullets under each weapon pool size at halfView 20', () => {
    for (const id of WEAPON_IDS) {
      const h = harness([]);
      const p = player(id);
      p.ammo = 1e9; // a long burst, not a run out of rounds
      h.entities.push(p);
      h.actions.shoot = true;
      let most = 0;
      for (let t = 0; t < 30000; t += 16) {
        p.update(16, h.world);
        for (const b of h.entities) if (b.alive && b.type === 'bullet-player') b.update(16, h.world);
        cullBulletsOutOfView(h.entities, 0, 20);
        const live = h.entities.filter((b) => b.alive && b.type === 'bullet-player').length;
        most = Math.max(most, live);
      }
      expect(most, id).toBeLessThanOrEqual(BULLET_LOOK[id].count);
      expect(BULLET_LOOK[id].count).toBeGreaterThan(0);
    }
  });

  test('the shotgun uses one shell per trigger pull with the pellet count from its data', () => {
    expect(WEAPONS.shotgun.angles.length).toBe(5);
  });
});
