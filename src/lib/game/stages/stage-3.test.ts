import { test, expect, describe } from 'bun:test';
import { stage3 } from './stage-3.js';
import { STAGES } from './index.js';
import { validateStage } from './validate.js';
import { createPlayer, PIT_DEATH_Y } from '../entities/player.js';
import { createGround, createPlatform } from '../entities/terrain.js';
import { processCollisions, type CollisionContext } from '../systems/collision.js';
import type { Entity, World } from '../types.js';
import { ENEMY_TYPES } from '../enemies.js';
import { createMidBoss } from '../entities/mid-boss.js';
import { MID_BOSSES } from '../mid-bosses.js';

const DT = 1000 / 60;

interface Surface {
  kind: 'ground' | 'platform';
  x: number;
  width: number;
  top: number;
}

function surfacesOf(stage = stage3): Surface[] {
  return [
    ...stage.ground.map((g): Surface => ({ kind: 'ground', x: g.x, width: g.width, top: g.y + g.height })),
    ...stage.platforms.map((p): Surface => ({ kind: 'platform', x: p.x, width: p.width, top: p.y + p.height })),
  ];
}

function terrainOf(stage = stage3): Entity[] {
  return [
    ...stage.ground.map((g) => createGround(g)),
    ...stage.platforms.map((p) => createPlatform(p)),
  ];
}

/** Runs the real player update and collision code for one jump from a surface, in one direction. */
function simulateJump(startX: number, startTop: number, dir: -1 | 1, stage = stage3): { x: number; top: number; surface: Surface } | null {
  const player = createPlayer(startX, startTop);
  player.onGround = true;
  const terrain = terrainOf(stage);
  const entities: Entity[] = [player, ...terrain];
  const actions = { left: false, right: false, jump: true, shoot: false, grenade: false, up: false, down: false };
  const world: World = {
    entities,
    actions,
    spawn() {},
    kill(e) { e.alive = false; },
    emit() {},
    camera: { x: startX },
  };
  const ctx: CollisionContext = {
    score: 0, lives: 3,
    onScoreChange() {}, onLivesChange() {}, onGameOver() {},
  };
  const surfaceAt = (x: number, y: number): Surface | null => {
    const hit = surfacesOf(stage).find((s) => Math.abs(s.top - y) < 1e-6 && x + 0.5 >= s.x && x + 0.5 <= s.x + s.width);
    return hit ?? null;
  };

  let leftGround = false;
  for (let i = 0; i < 240; i++) {
    actions.right = dir > 0;
    actions.left = dir < 0;
    // jump is an edge input: true only on the first tick
    player.update(DT, world);
    actions.jump = false;
    processCollisions(world, ctx);
    if (!player.onGround) leftGround = true;
    if (player.y < PIT_DEATH_Y) return null;
    if (leftGround && player.onGround) {
      const s = surfaceAt(player.x, player.y);
      if (!s) return null;
      return { x: player.x, top: player.y, surface: s };
    }
  }
  return null;
}

function jumpFrom(s: Surface, x: number, dir: -1 | 1) {
  return simulateJump(x, s.top, dir);
}

const sameSurface = (a: Surface, b: Surface) => a.kind === b.kind && a.x === b.x && a.width === b.width && a.top === b.top;

describe('stage 3 data', () => {
  test('is the third stage, validates, and uses every current enemy type', () => {
    expect(STAGES.map((s) => s.id)).toEqual([1, 2, 3]);
    expect(STAGES[2]).toBe(stage3);
    expect(() => validateStage(stage3)).not.toThrow();
    expect(stage3.name).toBe('Snow Summit');
    expect(stage3.theme).toBe('snow');
    expect(stage3.length).toBe(280);
    expect(stage3.cameraMaxX).toBe(280);
    expect(stage3.bosses).toEqual(['capung']);
    expect(stage3.bossHp).toBe(600);
    expect(stage3.bossTrigger.bossSpawnX).toBe(250);
    expect(stage3.bossTrigger.bossSpawnY).toBe(7.5);
    expect(stage3.pickups.find((p) => p.x === 234)?.weapon).toBe('machinegun');
    expect(stage3.midBoss).toEqual({ kind: 'celeng', triggerX: 125, spawnX: 130, spawnY: 1, hp: 360 });
    expect(stage3.endGate).toEqual({ x: 275, type: 'boss-cleared' });
    const types = new Set(stage3.spawns.map((s) => s.type));
    for (const t of ENEMY_TYPES) expect(types.has(t as never), t).toBe(true);
  });

  test('has two pits and platforms, as designed', () => {
    expect(stage3.ground).toEqual([
      { x: 0, width: 70, y: 0, height: 1 },
      { x: 76, width: 100, y: 0, height: 1 },
      { x: 192, width: 88, y: 0, height: 1 },
    ]);
    expect(stage3.platforms).toEqual([
      { x: 40, y: 3, width: 12, height: 1 },
      { x: 90, y: 4, width: 12, height: 1 },
      { x: 152, y: 3, width: 10, height: 1 },
      { x: 163, y: 6, width: 10, height: 1 },
      { x: 181, y: 2, width: 6, height: 1 },
      { x: 200, y: 4, width: 12, height: 1 },
    ]);
  });
});

describe('mid-boss hp override', () => {
  test('createMidBoss defaults to the kind hp and honours the stage override', () => {
    const def = createMidBoss(0, 0, 'celeng');
    expect(def.hp).toBe(MID_BOSSES.celeng.hp);
    expect(def.hpMax).toBe(MID_BOSSES.celeng.hp);
    expect(def.hp).toBe(240);
    const over = createMidBoss(0, 0, 'celeng', 360);
    expect(over.hp).toBe(360);
    expect(over.hpMax).toBe(360);
    expect(createMidBoss(0, 0, 'bajaj').hp).toBe(MID_BOSSES.bajaj.hp);
  });
});

describe('stage 3 reachability with the real player and collision code', () => {
  test('both pits can be crossed: the first directly, the second via the platform over it', () => {
    const grounds = surfacesOf().filter((s) => s.kind === 'ground');
    expect(grounds).toHaveLength(3);

    // pit 70..76: jump from the left ground to the middle ground
    const first = jumpFrom(grounds[0], 69.5, 1);
    expect(first).not.toBeNull();
    expect(first!.surface).toEqual(grounds[1]);
    expect(first!.x).toBeGreaterThanOrEqual(76);

    // pit 176..192: left ground -> platform 181..187 top 3 -> right ground, step by step
    const overPit = surfacesOf().find((s) => s.kind === 'platform' && s.x === 181)!;
    const step1 = jumpFrom(grounds[1], 175, 1);
    expect(step1).not.toBeNull();
    expect(step1!.surface).toEqual(overPit);
    const step2 = jumpFrom(overPit, 186, 1);
    expect(step2).not.toBeNull();
    expect(step2!.surface).toEqual(grounds[2]);
  });

  test('every platform is reachable from the ground by a chain of real jumps', () => {
    const surfaces = surfacesOf();
    const reachable = new Set<Surface>(surfaces.filter((s) => s.kind === 'ground' && s.x === 0));
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      for (const dest of surfaces) {
        if (reachable.has(dest)) continue;
        let found = false;
        for (const src of [...reachable]) {
          for (let x = src.x; x <= src.x + src.width - 1 + 1e-9 && !found; x += 0.5) {
            for (const dir of [1, -1] as const) {
              const land = simulateJump(x, src.top, dir);
              if (land && sameSurface(land.surface, dest)) { found = true; break; }
            }
          }
          if (found) break;
        }
        if (found) {
          reachable.add(dest);
          changed = true;
        }
      }
    }
    // every surface is reachable from the start ground
    for (const s of surfaces) expect(reachable.has(s), `${s.kind} at ${s.x} top ${s.top}`).toBe(true);
  });

  test('every crate and prisoner stands on a surface reachable by jumps', () => {
    const surfaces = surfacesOf();
    const reachable = new Set<Surface>(surfaces.filter((s) => s.kind === 'ground' && s.x === 0));
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      for (const dest of surfaces) {
        if (reachable.has(dest)) continue;
        let found = false;
        for (const src of [...reachable]) {
          for (let x = src.x; x <= src.x + src.width - 1 + 1e-9 && !found; x += 0.5) {
            for (const dir of [1, -1] as const) {
              const land = simulateJump(x, src.top, dir);
              if (land && sameSurface(land.surface, dest)) { found = true; break; }
            }
          }
          if (found) break;
        }
        if (found) { reachable.add(dest); changed = true; }
      }
    }
    for (const c of stage3.pickups) {
      const s = surfaces.find((q) => q.top === c.y && c.x >= q.x && c.x + 1.4 <= q.x + q.width);
      expect(s, `pickup at ${c.x},${c.y}`).toBeDefined();
      expect(reachable.has(s!), `pickup at ${c.x},${c.y}`).toBe(true);
    }
    for (const p of stage3.prisoners) {
      const s = surfaces.find((q) => q.top === p.y && p.x >= q.x && p.x + 1 <= q.x + q.width);
      expect(s, `prisoner at ${p.x},${p.y}`).toBeDefined();
      expect(reachable.has(s!), `prisoner at ${p.x},${p.y}`).toBe(true);
    }
  });
});
