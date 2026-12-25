import { test, expect, describe } from 'bun:test';
import { isBulletOutOfView, cullBulletsOutOfView, PLAYER_BULLET_CULL_MARGIN, ENEMY_BULLET_CULL_MARGIN } from './view-cull.js';
import { createBullet } from '../entities/bullet.js';
import { createPlayer } from '../entities/player.js';
import { createActionMap } from './input.js';
import type { Entity, World } from '../types.js';

describe('isBulletOutOfView', () => {
  test('player bullet inside view plus margin is kept', () => {
    expect(isBulletOutOfView('bullet-player', 150 + 12, 150, 10)).toBe(false);
  });
  test('player bullet beyond halfView + 2 is culled, on both sides', () => {
    expect(isBulletOutOfView('bullet-player', 150 + 12 + 0.01, 150, 10)).toBe(true);
    expect(isBulletOutOfView('bullet-player', 150 - 12 - 0.01, 150, 10)).toBe(true);
  });
  test('enemy bullet may be up to halfView + 16 away (fired from off screen)', () => {
    expect(isBulletOutOfView('bullet-enemy', 150 + 10 + ENEMY_BULLET_CULL_MARGIN, 150, 10)).toBe(false);
    expect(isBulletOutOfView('bullet-enemy', 150 + 10 + ENEMY_BULLET_CULL_MARGIN + 0.01, 150, 10)).toBe(true);
  });
  test('margins are 2 and 16', () => {
    expect(PLAYER_BULLET_CULL_MARGIN).toBe(2);
    expect(ENEMY_BULLET_CULL_MARGIN).toBe(16);
  });
  test('other entity types are never culled by this rule', () => {
    expect(isBulletOutOfView('enemy-soldier', 999, 0, 10)).toBe(false);
  });
  test('wider views widen the cull range', () => {
    expect(isBulletOutOfView('bullet-player', 21, 0, 20)).toBe(false);
    expect(isBulletOutOfView('bullet-player', 23, 0, 20)).toBe(true);
  });
});

describe('cullBulletsOutOfView', () => {
  test('kills only out-of-view bullets and leaves other entities alone', () => {
    const near = createBullet('bullet-player', 100, 1, 20, 0);
    const far = createBullet('bullet-player', 300, 1, 20, 0);
    const farEnemyBullet = createBullet('bullet-enemy', 100 + 20, 1, 8, 0);
    const other: Entity = { ...near, id: 9, type: 'enemy-soldier', x: 900 } as Entity;
    const list = [near, far, farEnemyBullet, other];
    cullBulletsOutOfView(list, 100, 10);
    expect(near.alive).toBe(true);
    expect(far.alive).toBe(false);
    expect(farEnemyBullet.alive).toBe(true);
    expect(other.alive).toBe(true);
  });
});

describe('player bullet pool over a long hold', () => {
  test('holding shoot for 60 s at x 150 never has more than 40 live player bullets', () => {
    const DT = 1000 / 60;
    const CAMERA = 150;
    const HALF = 10;
    const actions = createActionMap();
    actions.shoot = true;
    const entities: Entity[] = [];
    const world: World = {
      entities,
      actions,
      spawn(t) {
        if (t.type === 'bullet-player') entities.push(createBullet('bullet-player', t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h));
      },
      kill(e) { e.alive = false; },
      emit() {},
      camera: { x: CAMERA },
    };
    const player = createPlayer(CAMERA, 1);
    entities.push(player);

    let maxLive = 0;
    const frames = Math.round(60_000 / DT);
    for (let f = 0; f < frames; f++) {
      for (const e of entities) if (e.alive) e.update(DT, world);
      cullBulletsOutOfView(entities, CAMERA, HALF);
      const live = entities.filter(e => e.alive && e.type === 'bullet-player').length;
      if (live > maxLive) maxLive = live;
      for (let i = entities.length - 1; i >= 0; i--) if (!entities[i].alive) entities.splice(i, 1);
    }
    expect(maxLive).toBeLessThanOrEqual(40);
    expect(maxLive).toBeGreaterThan(0);
  });
});
