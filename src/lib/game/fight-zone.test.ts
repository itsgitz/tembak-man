import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { fightRightEdge } from './systems/view-cull.js';

const g = globalThis as any;
const saved = {
  $state: g.$state,
  requestAnimationFrame: g.requestAnimationFrame,
  cancelAnimationFrame: g.cancelAnimationFrame,
};

let queue = new Map<number, (ts: number) => void>();
let nextId = 1;
function step(ts: number): void {
  const cbs = [...queue.values()];
  queue = new Map();
  for (const cb of cbs) cb(ts);
}

let createGame: typeof import('./game.js').createGame;

beforeEach(async () => {
  g.$state = (v: unknown) => v;
  g.requestAnimationFrame = (cb: (ts: number) => void) => { const id = nextId++; queue.set(id, cb); return id; };
  g.cancelAnimationFrame = (id: number) => { queue.delete(id); };
  queue = new Map();
  ({ createGame } = await import('./game.js'));
});

afterEach(() => {
  g.$state = saved.$state;
  g.requestAnimationFrame = saved.requestAnimationFrame;
  g.cancelAnimationFrame = saved.cancelAnimationFrame;
});

interface EnemySnapshot {
  entity: Entity;
  hp: number | undefined;
  alive: boolean;
}

/**
 * Runs stage 1 right while holding shoot. Every regular enemy that dies or loses hp must be
 * wholly inside the fight zone at that tick, judged with the camera before the tick.
 */
function runAndShoot(halfView: number, weapon: 'pistol' | 'machinegun') {
  queue = new Map();
  let now = 1000;
  let camera = 0;
  const game = createGame({ ownerDocument: { defaultView: new EventTarget() } } as any, () => {}, { random: () => 0 });
  game.setHalfView(halfView);
  game.start();
  const actions = game.getActions();
  actions.right = true;
  actions.shoot = true;

  let previous = new Map<number, EnemySnapshot>();
  let deaths = 0;
  let hurt = 0;
  let worstDeathEdge = -Infinity;
  let worstHurtEdge = -Infinity;

  for (let tick = 0; tick < 60 * 40; tick++) {
    const player = game.getEntities().find((e) => e.type === 'player' && e.alive) as any;
    if (player) {
      player.invincible = true;
      player.invincibleTimer = 9999;
      if (weapon !== 'pistol') { player.weapon = weapon; player.ammo = 100; }
    }
    camera = game.getCameraX();
    const zoneEdge = fightRightEdge(camera, halfView, false);
    const screenEdge = camera + halfView;
    now += 16.67;
    step(now);
    if (game.getCameraX() > 105) break;

    const live = game.getEntities().filter((e) => e.type.startsWith('enemy-') && e.alive);
    for (const e of live) {
      const prev = previous.get(e.id);
      const hp = (e as Entity & { hp?: number }).hp;
      const lostHp = prev && hp !== undefined && prev.hp !== undefined && hp < prev.hp;
      if (lostHp) {
        hurt += 1;
        const edge = e.x + e.w;
        if (edge > worstHurtEdge) worstHurtEdge = edge;
        expect(edge, `${weapon} halfView ${halfView}: enemy hurt beyond zone`).toBeLessThanOrEqual(zoneEdge + 1e-6);
      }
    }
    // Enemies that were alive before the tick and are gone or dead now died in this tick.
    for (const [id, snap] of previous) {
      if (snap.alive && !snap.entity.alive) {
        deaths += 1;
        const e = snap.entity;
        const edge = e.x + e.w;
        if (edge > worstDeathEdge) worstDeathEdge = edge;
        expect(edge, `${weapon} halfView ${halfView}: enemy died past screen edge`).toBeLessThanOrEqual(screenEdge + 1e-6);
        expect(edge, `${weapon} halfView ${halfView}: enemy died beyond zone`).toBeLessThanOrEqual(zoneEdge + 1e-6);
      }
    }
    previous = new Map(live.map((e) => [e.id, {
      entity: e,
      hp: (e as Entity & { hp?: number }).hp,
      alive: e.alive,
    }]));
  }
  game.stop();
  return { deaths, hurt, worstDeathEdge, worstHurtEdge };
}

describe('stage 1 run and shoot: enemies die only in the fight zone', () => {
  for (const halfView of [13.3, 16.2]) {
    for (const weapon of ['pistol', 'machinegun'] as const) {
      test(`halfView ${halfView}, ${weapon}`, () => {
        const result = runAndShoot(halfView, weapon);
        expect(result.deaths).toBeGreaterThan(0);
      });
    }
  }
});
