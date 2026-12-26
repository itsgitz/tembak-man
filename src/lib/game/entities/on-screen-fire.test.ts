import { test, expect, describe } from 'bun:test';
import type { Entity, World } from '../types.js';
import { createSoldier, createTurret, createDrone, VIEW_DELAY_MS, TELEGRAPH_MS } from './enemies.js';
import { createPlayer } from './player.js';
import { processCollisions, type CollisionContext } from '../systems/collision.js';

const DT = 16;

function makeWorld(entities: Entity[], shots: number[], cameraX: number, clock: { ms: number }): World {
  return {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn: (t) => { if (t.type === 'bullet-enemy') shots.push(clock.ms); },
    kill: (e) => { e.alive = false; },
    emit: () => {},
    camera: { x: cameraX, halfView: 10 },
  };
}

describe('regular enemies attack only from inside the view', () => {
  for (const [name, make] of [
    ['soldier', () => createSoldier(39, 1, 0.5)],
    ['turret', () => createTurret(39, 1)],
    ['drone', () => createDrone(39, 0, 6)],
  ] as const) {
    test(`${name}: silent off screen, fires after it comes into view`, () => {
      const enemy = make() as Entity;
      const hold = enemy.x;
      const hero = createPlayer(47, 1) as unknown as Entity;
      const shots: number[] = [];
      const clock = { ms: 0 };
      const world = makeWorld([hero, enemy], shots, 51, clock); // view 41..61: the enemy is just outside
      for (; clock.ms < 6000; clock.ms += DT) {
        enemy.update(DT, world);
        enemy.x = hold;
        expect(enemy.telegraph ?? false).toBe(false);
      }
      expect(shots).toEqual([]);
      world.camera = { x: 46, halfView: 10 };
      const seenAt = clock.ms;
      for (; clock.ms < seenAt + 3000 && shots.length === 0; clock.ms += DT) { enemy.update(DT, world); enemy.x = hold; }
      expect(shots.length).toBe(1);
      expect(shots[0] - seenAt).toBeGreaterThanOrEqual(TELEGRAPH_MS);
      if (name !== 'soldier') expect(shots[0] - seenAt).toBeLessThanOrEqual(VIEW_DELAY_MS + DT);
    });
  }
});

describe('a hit during a jump', () => {
  const ctx: CollisionContext = { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} };
  const hitAt = (vy: number): number => {
    const hero = createPlayer(5, 4) as unknown as Entity;
    hero.vy = vy;
    const bullet = { id: 9001, type: 'bullet-enemy', x: 5.2, y: 5, vx: 12, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update() {} } as Entity;
    processCollisions(makeWorld([hero, bullet], [], 5, { ms: 0 }), ctx);
    expect(hero.invincible).toBe(true);
    return hero.vy;
  };
  test('keeps a fast climb, and lifts a falling hero', () => {
    expect(hitAt(12)).toBe(12);
    expect(hitAt(-8)).toBe(5);
  });
});
