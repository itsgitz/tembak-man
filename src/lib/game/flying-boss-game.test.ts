import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import type { GameEvent } from './events.js';
import { createBullet } from './entities/bullet.js';
import { createSoldier } from './entities/enemies.js';
import { BOSS_NAMES } from './bosses.js';
import { stage1 } from './stages/stage-1.js';
import { stage2 } from './stages/stage-2.js';
import { stage3 } from './stages/stage-3.js';
import { FLYING_BOSS_W, FLYING_HOVER_Y } from './entities/flying-boss.js';
import { ARENA_HALF } from './systems/arena.js';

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
let gameState: typeof import('./state.svelte.js').gameState;
let now = 1000;

beforeEach(async () => {
  g.$state = (v: unknown) => v;
  g.requestAnimationFrame = (cb: (ts: number) => void) => { const id = nextId++; queue.set(id, cb); return id; };
  g.cancelAnimationFrame = (id: number) => { queue.delete(id); };
  queue = new Map();
  ({ createGame } = await import('./game.js'));
  ({ gameState } = await import('./state.svelte.js'));
  now = 1000;
});

afterEach(() => {
  g.$state = saved.$state;
  g.requestAnimationFrame = saved.requestAnimationFrame;
  g.cancelAnimationFrame = saved.cancelAnimationFrame;
});

function setup() {
  const win = new EventTarget();
  const canvas: any = { ownerDocument: { defaultView: win } };
  const events: GameEvent[] = [];
  const game = createGame(canvas, () => {}, { random: () => 0 });
  game.setHalfView(10);
  game.subscribe((e) => events.push(e));
  game.start();
  return { game, events };
}

function frame(ms = 16): void {
  now += ms;
  step(now);
}

const hero = (game: ReturnType<typeof createGame>) =>
  game.getEntities().find((e) => e.type === 'player' && e.alive) as any;

function clearRegularEnemies(game: ReturnType<typeof createGame>): void {
  for (const e of game.getEntities()) {
    if (e.type.startsWith('enemy-') || e.type === 'bullet-enemy' || e.type === 'grenade-enemy') e.alive = false;
  }
}

function holdHeroAt(game: ReturnType<typeof createGame>, x: number, y = 1): void {
  const p = hero(game);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.invincible = true;
  p.invincibleTimer = 10000;
  p.facingRight = true;
}

function moveUntil(game: ReturnType<typeof createGame>, x: number, done: () => boolean, max = 1000): boolean {
  for (let i = 0; i < max; i++) {
    holdHeroAt(game, x);
    clearRegularEnemies(game);
    frame();
    if (done()) return true;
  }
  return false;
}

function bossOf(game: ReturnType<typeof createGame>, mid: boolean): (Entity & { hp: number; hpMax: number; midBoss?: string; bossKind?: string }) | undefined {
  return game.getEntities().find((e) => e.type === 'boss' && e.alive && (mid ? !!e.midBoss : !e.midBoss)) as any;
}

/** Clears stages 1 and 2 and stops as soon as stage 3 starts playing. */
function toStage3(): { game: ReturnType<typeof createGame>; events: GameEvent[] } {
  const { game, events } = setup();
  frame();
  for (const stage of [stage1, stage2]) {
    expect(moveUntil(game, stage.midBoss.triggerX + 5, () => !!bossOf(game, true))).toBe(true);
    const mid = bossOf(game, true)!;
    clearRegularEnemies(game);
    frame();
    mid.alive = false;
    clearRegularEnemies(game);
    frame();
    expect(bossOf(game, true)).toBeUndefined();
    expect(moveUntil(game, stage.bossTrigger.x + 5, () => !!bossOf(game, false))).toBe(true);
    const finalBoss = bossOf(game, false)!;
    clearRegularEnemies(game);
    frame();
    finalBoss.alive = false;
    clearRegularEnemies(game);
    frame();
    for (let i = 0; i < 300 && gameState.stageIndex < stage.id; i++) { clearRegularEnemies(game); frame(); }
    expect(gameState.stageIndex).toBe(stage.id);
  }
  expect(gameState.screen).toBe('playing');
  expect(gameState.stageIndex).toBe(2);
  // clear the stage 3 mid-boss so the final boss trigger is unlocked
  expect(moveUntil(game, stage3.midBoss.triggerX + 5, () => !!bossOf(game, true))).toBe(true);
  const mid = bossOf(game, true)!;
  clearRegularEnemies(game);
  frame();
  mid.alive = false;
  clearRegularEnemies(game);
  frame();
  for (let i = 0; i < 30 && bossOf(game, true); i++) { clearRegularEnemies(game); frame(); }
  expect(bossOf(game, true)).toBeUndefined();
  return { game, events };
}

describe('stage 3 flying boss in a run', () => {
  test('triggers as CAPUNG at 7 with HUD hp, a full arena, quiet removal outside and boss-phase events', () => {
    const { game, events } = toStage3();
    // approach just before the trigger without adding the test enemies yet
    expect(moveUntil(game, 233, () => true)).toBe(true);
    // put regular enemies outside and inside the future arena before the trigger
    const outsideLeft = createSoldier(100, 1);
    const outsideRight = createSoldier(280, 1);
    const inside = createSoldier(250, 1);
    game.getEntities().push(outsideLeft, outsideRight, inside);
    const scoreBefore = gameState.score;
    const phasesBefore = events.filter((e) => e.type === 'boss-phase').length;
    let spawned = false;
    for (let i = 0; i < 200 && !spawned; i++) {
      holdHeroAt(game, 239);
      frame();
      spawned = !!bossOf(game, false);
    }
    expect(spawned).toBe(true);
    const boss = bossOf(game, false)! as Entity & { hp: number; hpMax: number; bossKind: string; y: number; phase: number };
    expect(boss.type).toBe('boss');
    expect(boss.bossKind).toBe('capung');
    expect(boss.w).toBe(FLYING_BOSS_W);
    expect(boss.hp).toBe(stage3.bossHp);
    expect(boss.hpMax).toBe(stage3.bossHp);
    expect(gameState.bossName).toBe(BOSS_NAMES.capung);
    expect(gameState.bossName).toBe('CAPUNG');
    expect(gameState.bossHp).toBe(stage3.bossHp);
    expect(gameState.bossHpMax).toBe(stage3.bossHp);
    expect(boss.y).toBeGreaterThanOrEqual(FLYING_HOVER_Y - 0.26);
    expect(boss.y).toBeLessThanOrEqual(FLYING_HOVER_Y + 0.26);
    // quiet removal: no points, no death event
    expect(outsideLeft.alive).toBe(false);
    expect(outsideLeft.leftBehind).toBe(true);
    expect(outsideRight.alive).toBe(false);
    expect(outsideRight.leftBehind).toBe(true);
    expect(inside.alive).toBe(true);
    expect(gameState.score).toBe(scoreBefore);
    expect(events.some((e) => e.type === 'enemy-death')).toBe(false);
    // arena is [228, 272] around bossSpawnX 250; boss spawns inside it
    const arena = { left: stage3.bossTrigger.bossSpawnX - ARENA_HALF, right: stage3.bossTrigger.bossSpawnX + ARENA_HALF };
    expect(arena).toEqual({ left: 228, right: 272 });
    expect(boss.x).toBeGreaterThanOrEqual(arena.left);
    expect(boss.x + boss.w).toBeLessThanOrEqual(arena.right);
    expect(events.filter((e) => e.type === 'boss-phase')).toHaveLength(phasesBefore + 1);
    expect(events.filter((e) => e.type === 'boss-phase')[phasesBefore]).toEqual({ type: 'boss-phase', phase: 1 });

    // phase changes emit boss-phase for music and shake
    const hpNow = boss.hp;
    boss.hp = 300;
    clearRegularEnemies(game);
    frame();
    expect(events.filter((e) => e.type === 'boss-phase')).toHaveLength(phasesBefore + 2);
    expect(events.filter((e) => e.type === 'boss-phase')[phasesBefore + 1]).toEqual({ type: 'boss-phase', phase: 2 });
    expect(boss.hp).toBe(300);
    void hpNow;
  });

  test('a real bullet defeat gives victory once with 5000 points and the stage is not cleared twice', () => {
    const { game, events } = toStage3();
    expect(moveUntil(game, stage3.bossTrigger.x - 1, () => !!bossOf(game, false))).toBe(true);
    const boss = bossOf(game, false)! as Entity & { hp: number; hpMax: number; bossKind: string; phase: number };
    clearRegularEnemies(game);
    frame();
    // show the boss and its arena; kill it with a player bullet through the real collision code
    const lives = gameState.lives;
    const before = gameState.score;
    boss.hp = 10;
    const rain = createBullet('bullet-enemy', boss.x - 8, 12, 0, -8);
    game.getEntities().push(rain);
    game.getEntities().push(createBullet('bullet-player', boss.x + 0.5, boss.y + 0.5, 0, 0, 1, 1, { damage: 10 }));
    frame();
    expect(boss.alive).toBe(false);
    expect(rain.alive).toBe(false); // its shots go with it
    expect(gameState.screen).toBe('victory');
    expect(gameState.stageIndex).toBe(2);
    expect(gameState.score).toBe(before + 5000 + 1000 * lives);
    expect(events.filter((e) => e.type === 'enemy-death' && e.kind === 'boss')).toHaveLength(1);
    const after = gameState.score;
    for (let i = 0; i < 30; i++) { clearRegularEnemies(game); frame(); }
    expect(gameState.score).toBe(after);
    expect(gameState.screen).toBe('victory');
    game.stop();
  });

  test('stage 3 data keeps every regular spawn outside the boss arena and moves the crate inside it', () => {
    const arenaLeft = stage3.bossTrigger.bossSpawnX - ARENA_HALF;
    const arenaRight = stage3.bossTrigger.bossSpawnX + ARENA_HALF;
    for (const s of stage3.spawns) {
      const groupEnd = s.x + 2 * (s.count - 1);
      expect(groupEnd, `${s.type} at ${s.x}`).toBeLessThan(arenaLeft);
    }
    expect(stage3.spawns.find((s) => s.type === 'enemy-drone' && s.x === 214)?.altitude).toBe(9);
    expect(stage3.spawns.some((s) => s.type === 'enemy-soldier' && s.x === 225)).toBe(true);
    const crate = stage3.pickups.find((p) => p.x === 234);
    expect(crate).toBeDefined();
    expect(crate!.x).toBeGreaterThanOrEqual(arenaLeft);
    expect(crate!.x + 1.4).toBeLessThanOrEqual(arenaRight);
    expect(crate!.x).toBeLessThan(stage3.bossTrigger.x);
  });
});
