import { test, expect, describe } from 'bun:test';
import { ENEMY_TYPES, ENEMIES, isEnemy, isGroundEnemy } from './enemies.js';
import { processCollisions } from './systems/collision.js';
import { knifeVictims } from './systems/knife.js';
import { blastVictims } from './systems/blast.js';
import { createPlayer } from './entities/player.js';
import { createBullet } from './entities/bullet.js';
import { createGrenade } from './entities/grenade.js';
import type { Entity, World } from './types.js';

const dummy = (type: Entity['type'], x: number): Entity =>
  ({ id: 900 + x, type, x, y: 1, vx: 0, vy: 0, w: 1, h: 1.8, alive: true, mesh: null, update() {} });

function run(entities: Entity[]) {
  const out = { score: 0, lives: 3 };
  const world = { entities, actions: {} as World['actions'], spawn() {}, kill: (e: Entity) => { e.alive = false; }, emit() {}, camera: { x: 0 } } as World;
  processCollisions(world, { score: 0, lives: 3, onScoreChange: (p) => { out.score += p; }, onLivesChange: (n) => { out.lives = n; }, onGameOver() {} });
  return out;
}

describe('enemy registry', () => {
  test('player, boss and bullets are not regular enemies', () => {
    for (const t of ['player', 'boss', 'bullet-enemy', 'grenade', 'terrain'] as const) {
      expect(isEnemy(t)).toBe(false);
    }
  });

  // the shield soldier has its own rule for bullets from the front, so it is not in the bullet test
  for (const type of ENEMY_TYPES) {
    if (type !== 'enemy-shield') {
      test(`${type}: a bullet kills it for its points, in both list orders`, () => {
        for (const flip of [false, true]) {
          const e = dummy(type, 20);
          const b = createBullet('bullet-player', 20.2, 1.5, 10, 0);
          expect(run(flip ? [e, b] : [b, e]).score).toBe(ENEMIES[type].points);
          expect(e.alive).toBe(false);
          expect(b.alive).toBe(false);
        }
      });
    }

    test(`${type}: touching it costs a life`, () => {
      const hero = createPlayer(20, 1);
      expect(run([hero, dummy(type, 20)]).lives).toBe(2);
      const again = createPlayer(20, 1);
      expect(run([dummy(type, 20), again]).lives).toBe(2);
    });

    test(`${type}: a grenade and a rocket blast reach it`, () => {
      const e = dummy(type, 20);
      expect(blastVictims([e], 20, 2, 1)).toEqual([e]);
      const g = createGrenade(20, 1, 0, 0);
      g.fuse = 1;
      const out = { score: 0, lives: 3 };
      const world = { entities: [g, e], actions: {} as World['actions'], spawn() {}, kill: (x: Entity) => { x.alive = false; }, emit() {}, camera: { x: 0 } } as World;
      g.update(16, world);
      processCollisions(world, { score: 0, lives: 3, onScoreChange: (p) => { out.score += p; }, onLivesChange() {}, onGameOver() {} });
      expect(e.alive).toBe(false);
      expect(out.score).toBe(ENEMIES[type].points);
    });

    test(`${type}: the knife reaches ground enemies only`, () => {
      const hero = createPlayer(18, 1);
      expect(knifeVictims(hero, [dummy(type, 20)]).length).toBe(isGroundEnemy(type) ? 1 : 0);
    });
  }
});
