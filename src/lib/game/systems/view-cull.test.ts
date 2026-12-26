import { test, expect, describe } from 'bun:test';
import {
  isBulletOutOfView, isPlayerBulletOutOfView, cullBulletsOutOfView, fightInset, fightRightEdge,
  inFightZone, isOnScreen, isWhollyOnScreen, ENEMY_BULLET_CULL_MARGIN, BULLET_FADE_UNITS,
} from './view-cull.js';
import { createBullet } from '../entities/bullet.js';
import { createPlayer } from '../entities/player.js';
import { createActionMap } from './input.js';
import type { Entity, World } from '../types.js';

function makeWorld(cameraX: number, halfView?: number, arena: { left: number; right: number } | null = null): World {
  return {
    entities: [],
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, down: false },
    spawn() {}, kill() {}, emit() {},
    camera: halfView === undefined ? { x: cameraX } : { x: cameraX, halfView },
    arena,
  };
}

describe('fight zone rule', () => {
  test('inset is max(3, halfView / 3) for both screen widths', () => {
    expect(fightInset(13.3)).toBeCloseTo(13.3 / 3, 9);
    expect(fightInset(16.2)).toBeCloseTo(16.2 / 3, 9);
    expect(fightInset(8)).toBe(3);
  });

  test('right edge has the inset normally and is the screen edge inside an arena', () => {
    for (const halfView of [13.3, 16.2]) {
      expect(fightRightEdge(100, halfView, false)).toBeCloseTo(100 + halfView - fightInset(halfView), 9);
      expect(fightRightEdge(100, halfView, true)).toBeCloseTo(100 + halfView, 9);
    }
  });

  test('a right-moving bullet is culled when its leading side passes the zone edge', () => {
    for (const halfView of [13.3, 16.2]) {
      const edge = fightRightEdge(100, halfView, false);
      expect(isPlayerBulletOutOfView(edge - 0.4 - 0.01, 20, 0, 0.4, 100, halfView, false)).toBe(false);
      expect(isPlayerBulletOutOfView(edge - 0.4 + 0.01, 20, 0, 0.4, 100, halfView, false)).toBe(true);
    }
  });

  test('inside an arena a right-moving bullet reaches the screen edge', () => {
    for (const halfView of [13.3, 16.2]) {
      const screen = 100 + halfView;
      expect(isPlayerBulletOutOfView(screen - 0.4 - 0.01, 20, 0, 0.4, 100, halfView, true)).toBe(false);
      expect(isPlayerBulletOutOfView(screen - 0.4 + 0.01, 20, 0, 0.4, 100, halfView, true)).toBe(true);
    }
  });

  test('an up shot near the right end of a stage is not culled by the right rule', () => {
    for (const halfView of [13.3, 16.2]) {
      const x = 100 + halfView - 0.1; // past the fight zone edge, still on screen
      expect(isPlayerBulletOutOfView(x, 0, 20, 0.2, 100, halfView, false)).toBe(false);
      expect(isBulletOutOfView('bullet-player', x, 100, halfView, { vx: 0, vy: 20, w: 0.2 })).toBe(false);
    }
  });

  test('an up-fired shotgun pellet with small sideways speed is not culled by the inset', () => {
    for (const halfView of [13.3, 16.2]) {
      const x = 100 + halfView - 0.1;
      expect(isPlayerBulletOutOfView(x, 4.99, 23.5, 0.4, 100, halfView, false)).toBe(false);
      expect(isPlayerBulletOutOfView(x, -4.99, 23.5, 0.4, 100, halfView, false)).toBe(false);
    }
  });

  test('a left shot is culled at the left screen edge (margin 0)', () => {
    for (const halfView of [13.3, 16.2]) {
      const left = 100 - halfView;
      expect(isPlayerBulletOutOfView(left + 0.01, -20, 0, 0.4, 100, halfView, false)).toBe(false);
      expect(isPlayerBulletOutOfView(left - 0.01, -20, 0, 0.4, 100, halfView, false)).toBe(true);
    }
  });

  test('enemy bullets keep the wide off-screen margin', () => {
    expect(isBulletOutOfView('bullet-enemy', 150 + 10 + ENEMY_BULLET_CULL_MARGIN, 150, 10)).toBe(false);
    expect(isBulletOutOfView('bullet-enemy', 150 + 10 + ENEMY_BULLET_CULL_MARGIN + 0.01, 150, 10)).toBe(true);
    expect(ENEMY_BULLET_CULL_MARGIN).toBe(16);
  });

  test('other entity types are never culled by this rule', () => {
    expect(isBulletOutOfView('enemy-soldier', 999, 0, 10)).toBe(false);
  });
});

describe('inFightZone', () => {
  test('an enemy beyond the right zone edge is not in the zone; wholly inside is', () => {
    const world = makeWorld(100, 13.3);
    const edge = fightRightEdge(100, 13.3, false);
    const partly = { id: 1, type: 'enemy-soldier', x: edge - 0.4, y: 1, vx: 0, vy: 0, w: 0.8, h: 1.8, alive: true, mesh: null, update() {} } as Entity;
    expect(inFightZone(partly, world)).toBe(false);
    partly.x = edge - 0.8;
    expect(inFightZone(partly, world)).toBe(true);
  });

  test('a world without halfView has no zone limit', () => {
    const e = { id: 1, type: 'enemy-soldier', x: 999, y: 1, vx: 0, vy: 0, w: 0.8, h: 1.8, alive: true, mesh: null, update() {} } as Entity;
    expect(inFightZone(e, makeWorld(0))).toBe(true);
  });
});

describe('isOnScreen for regular attackers', () => {
  const at = (x: number, w = 0.8): Entity =>
    ({ id: 1, type: 'enemy-soldier', x, y: 1, vx: 0, vy: 0, w, h: 1.8, alive: true, mesh: null, update() {} }) as Entity;

  test('uses the fight zone right edge and the left screen edge', () => {
    const world = makeWorld(100, 13.3); // view 86.7..113.3, zone edge 100 + 13.3 - 13.3 / 3 = 108.867
    const edge = fightRightEdge(100, 13.3, false);
    expect(isOnScreen(at(edge - 0.81), world)).toBe(true); // whole hitbox just inside
    expect(isOnScreen(at(edge - 0.79), world)).toBe(false); // front inside, back outside
    expect(isOnScreen(at(100 - 13.3 - 0.1), world)).toBe(false);
    expect(isOnScreen(at(100 - 13.3 + 0.1), world)).toBe(true);
  });

  test('inside an arena regular attackers use the full screen edge', () => {
    const world = makeWorld(100, 13.3, { left: 80, right: 120 });
    expect(isOnScreen(at(100 + 13.3 - 0.9), world)).toBe(true);
  });

  test('a world without halfView has no limit', () => {
    expect(isOnScreen(at(999), makeWorld(0))).toBe(true);
  });

  test('the flying boss keeps the full screen rule (not the fight inset)', () => {
    const boss = { id: 2, type: 'boss', x: 109, y: 7, vx: 0, vy: 0, w: 5, h: 2, alive: true, mesh: null, update() {} } as Entity;
    expect(isOnScreen(boss, makeWorld(100, 13.3))).toBe(true);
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

  test('sets a fade hint from 1 to 0 over the last 1.5 units before the zone edge', () => {
    const edge = fightRightEdge(100, 13.3, false);
    const w = 0.4;
    const far = createBullet('bullet-player', edge - w - BULLET_FADE_UNITS - 1, 1, 20, 0, w);
    const atEdgeOfFade = createBullet('bullet-player', edge - w - BULLET_FADE_UNITS, 1, 20, 0, w);
    const half = createBullet('bullet-player', edge - w - BULLET_FADE_UNITS / 2, 1, 20, 0, w);
    const atEdge = createBullet('bullet-player', edge - w, 1, 20, 0, w);
    const list = [far, atEdgeOfFade, half, atEdge];
    cullBulletsOutOfView(list, 100, 13.3);
    expect(far.fade).toBe(1);
    expect(atEdgeOfFade.fade).toBe(1);
    expect(half.fade).toBeCloseTo(0.5, 9);
    expect(atEdge.fade).toBe(0);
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

describe('both sides follow one rule', () => {
  const at = (x: number, type: Entity['type'] = 'enemy-soldier') => ({ type, x, y: 1, w: 0.8, h: 1.8, alive: true }) as Entity;
  const world = { camera: { x: 100, halfView: 13.5 }, arena: null } as unknown as World; // zone right edge 109

  test('an enemy may attack exactly where bullets can hurt it', () => {
    for (let x = 85; x < 115; x += 0.1) expect(isOnScreen(at(x), world)).toBe(inFightZone(at(x), world));
    expect(isOnScreen(at(108.5), world)).toBe(false); // centre inside, hitbox not
    expect(isOnScreen(at(108.1), world)).toBe(true);
  });

  test('a grenade reaches an enemy past the zone but not one past the screen', () => {
    expect(isWhollyOnScreen(at(112), world)).toBe(true);
    expect(isWhollyOnScreen(at(113), world)).toBe(false);
  });

  test('shots upwards start outside the left edge and still live; shots to the left do not', () => {
    expect(isPlayerBulletOutOfView(-0.35, 0, 20, 0.15, 13.5, 13.5, false)).toBe(false);
    expect(isPlayerBulletOutOfView(-0.35, -4, 20, 0.15, 13.5, 13.5, false)).toBe(false);
    expect(isPlayerBulletOutOfView(-0.35, -20, 0, 0.4, 13.5, 13.5, false)).toBe(true);
  });
});
