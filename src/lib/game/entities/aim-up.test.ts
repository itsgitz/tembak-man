import { test, expect, describe } from 'bun:test';
import { createPlayer, AIM_UP_MUZZLE_DX, AIM_UP_MUZZLE_Y } from './player.js';
import { createDrone } from './enemies.js';
import { createBullet, VIEW_TOP } from './bullet.js';
import { createActionMap, consumeEdges } from '../systems/input.js';
import { processCollisions } from '../systems/collision.js';
import type { Entity, World } from '../types.js';

const DT = 1000 / 60;

interface Spawned { type: string; x: number; y: number; vx: number; vy: number; w?: number; h?: number }

/** Minimal world: spawns real bullets, records other spawns, and emits into a list. */
function harness(entities: Entity[]) {
  const spawned: Spawned[] = [];
  const events: unknown[] = [];
  const world: World = {
    entities,
    actions: createActionMap(),
    spawn(t) {
      spawned.push(t as Spawned);
      if (t.type === 'bullet-player' || t.type === 'bullet-enemy') {
        entities.push(createBullet(t.type, t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h));
      }
    },
    kill(e) { e.alive = false; },
    emit(ev) { events.push(ev); },
    camera: { x: 0 },
  };
  const ctx = {
    score: 0, lives: 3,
    onScoreChange() {}, onLivesChange() {}, onGameOver() {},
  };
  /** One fixed tick: player (and bullets) update, then collisions, then edges consumed. */
  function tick(): void {
    for (const e of [...entities]) if (e.alive && e.type !== 'enemy-drone') e.update(DT, world);
    processCollisions(world, ctx);
    consumeEdges(world.actions);
    for (let i = entities.length - 1; i >= 0; i--) if (!entities[i].alive) entities.splice(i, 1);
  }
  return { world, spawned, events, tick };
}

describe('createActionMap up', () => {
  test('up is false by default', () => {
    expect(createActionMap().up).toBe(false);
  });
});

describe('aim-up shooting', () => {
  test('vertical bullet: vx 0, vy 20, 0.2 x 0.5, centred on the raised muzzle', () => {
    const p = createPlayer(5, 1);
    p.onGround = true;
    const h = harness([p]);
    h.world.actions.up = true;
    h.world.actions.shoot = true;
    p.update(DT, h.world);
    const b = h.spawned.find(s => s.type === 'bullet-player')!;
    expect(b.vx).toBe(0);
    expect(b.vy).toBe(20);
    expect(b.w).toBe(0.2);
    expect(b.h).toBe(0.5);
    // bullet centre x = origin (x + 0.5) + muzzle offset
    expect(b.x + 0.1).toBeCloseTo(5 + 0.5 + AIM_UP_MUZZLE_DX, 6);
    // bullet centre y = muzzle height
    expect(b.y + 0.25).toBeCloseTo(1 + AIM_UP_MUZZLE_Y, 1); // gravity moves y by < 0.01 in one tick
    const shot = h.events.find(e => (e as { type: string }).type === 'shoot') as { x: number; y: number };
    expect(shot.x).toBeCloseTo(5 + 0.5 + AIM_UP_MUZZLE_DX, 6);
    expect(shot.y).toBeCloseTo(1 + AIM_UP_MUZZLE_Y, 1);
  });

  test('facing left mirrors the muzzle offset', () => {
    const p = createPlayer(5, 1);
    p.onGround = true;
    p.facingRight = false;
    const h = harness([p]);
    h.world.actions.up = true;
    h.world.actions.shoot = true;
    p.update(DT, h.world);
    const b = h.spawned.find(s => s.type === 'bullet-player')!;
    expect(b.x + 0.1).toBeCloseTo(5 + 0.5 - AIM_UP_MUZZLE_DX, 6);
    expect(b.vx).toBe(0);
  });

  test('aim-up works while running and while airborne', () => {
    const p = createPlayer(5, 1);
    p.onGround = false;
    p.vy = 3;
    const h = harness([p]);
    h.world.actions.up = true;
    h.world.actions.right = true;
    h.world.actions.shoot = true;
    p.update(DT, h.world);
    const b = h.spawned.find(s => s.type === 'bullet-player')!;
    expect(b.vx).toBe(0);
    expect(b.vy).toBe(20);
  });

  test('horizontal shooting is unchanged when up is not held', () => {
    const p = createPlayer(5, 1);
    p.onGround = true;
    const h = harness([p]);
    h.world.actions.shoot = true;
    p.update(DT, h.world);
    const b = h.spawned.find(s => s.type === 'bullet-player')!;
    expect(b.vx).toBe(20);
    expect(b.vy).toBe(0);
    expect(b.x).toBe(6); // x + w (right edge)
    expect(b.y).toBeCloseTo(1.8, 1);
    expect(b.w).toBe(0.4);
    expect(b.h).toBe(0.15);
  });

  test('horizontal facing left is unchanged', () => {
    const p = createPlayer(5, 1);
    p.onGround = true;
    p.facingRight = false;
    const h = harness([p]);
    h.world.actions.shoot = true;
    p.update(DT, h.world);
    const b = h.spawned.find(s => s.type === 'bullet-player')!;
    expect(b.vx).toBe(-20);
    expect(b.x).toBe(4.5);
  });

  test('up is held: it is not cleared by consumeEdges', () => {
    const p = createPlayer(5, 1);
    const h = harness([p]);
    h.world.actions.up = true;
    h.tick();
    h.tick();
    expect(h.world.actions.up).toBe(true);
  });

  test('aim-up flag follows the held action each frame', () => {
    const p = createPlayer(5, 1);
    const h = harness([p]);
    h.world.actions.up = true;
    p.update(DT, h.world);
    expect(p.aimUp).toBe(true);
    h.world.actions.up = false;
    p.update(DT, h.world);
    expect(p.aimUp).toBe(false);
  });
});

describe('vertical bullet', () => {
  test('is culled when it leaves the top of the view', () => {
    const b = createBullet('bullet-player', 0, VIEW_TOP - 0.2, 0, 20, 0.2, 0.5);
    b.update(DT, { entities: [], actions: createActionMap() } as unknown as World);
    b.update(DT, { entities: [], actions: createActionMap() } as unknown as World);
    expect(b.alive).toBe(false);
  });

  test('stays alive while inside the view', () => {
    const b = createBullet('bullet-player', 0, 5, 0, 20, 0.2, 0.5);
    b.update(DT, { entities: [], actions: createActionMap() } as unknown as World);
    expect(b.alive).toBe(true);
  });

  test('moves less than its hitbox height per 60 Hz tick (no tunnelling)', () => {
    expect(20 * (DT / 1000)).toBeLessThan(0.5);
  });
});

describe('aim-up kills drones overhead', () => {
  for (const altitude of [6, 8]) {
    test(`stationary player on the ground kills a drone at altitude ${altitude}`, () => {
      const p = createPlayer(5, 1);
      const drone = createDrone(5.3, 0, altitude);
      drone.vx = 0; // hold it over the player
      const h = harness([p, drone]);
      h.world.actions.up = true;
      h.world.actions.shoot = true;
      let ticks = 0;
      while (drone.alive && ticks < 300) {
        // stay on the ground: drop the physics result, keep the player still
        p.y = 1; p.vy = 0; p.onGround = true; p.vx = 0;
        h.tick();
        ticks++;
      }
      expect(drone.alive).toBe(false);
      expect(h.events).toContainEqual(expect.objectContaining({ type: 'enemy-death', kind: 'drone' }));
    });
  }

  test('horizontal shot does not reach a drone at altitude 6', () => {
    const p = createPlayer(5, 1);
    const drone = createDrone(5.3, 0, 6);
    drone.vx = 0;
    const h = harness([p, drone]);
    h.world.actions.shoot = true;
    for (let i = 0; i < 300; i++) {
      p.y = 1; p.vy = 0; p.onGround = true; p.vx = 0;
      h.tick();
    }
    expect(drone.alive).toBe(true);
  });
});
