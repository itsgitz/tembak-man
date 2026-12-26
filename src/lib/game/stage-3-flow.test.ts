import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { PIT_DEATH_Y } from './entities/player.js';
import { stage1 } from './stages/stage-1.js';
import { stage2 } from './stages/stage-2.js';
import { stage3 } from './stages/stage-3.js';
import { MID_BOSSES } from './mid-bosses.js';

// Same harness as mid-boss-game.test.ts: $state is identity, and rAF is a manual queue.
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
  const game = createGame(canvas, () => {}, { random: () => 0 });
  game.setHalfView(10);
  game.start();
  return game;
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

function holdHeroAt(game: ReturnType<typeof createGame>, x: number): void {
  const p = hero(game);
  if (!p) return;
  p.x = x;
  p.y = 1;
  p.vx = 0;
  p.vy = 0;
  p.invincible = true;
  p.invincibleTimer = 10000;
  p.facingRight = true;
}

function moveUntil(game: ReturnType<typeof createGame>, x: number, done: () => boolean, max = 900): boolean {
  for (let i = 0; i < max; i++) {
    holdHeroAt(game, x);
    clearRegularEnemies(game);
    frame();
    if (done()) return true;
  }
  return false;
}

function bossOf(game: ReturnType<typeof createGame>, mid: boolean): (Entity & { hp: number; hpMax: number }) | undefined {
  return game.getEntities().find((e) => e.type === 'boss' && e.alive && (mid ? !!e.midBoss : !e.midBoss)) as any;
}

/** Brings the camera to the current stage's mid-boss, kills it, then kills the final boss and waits for the screen change. */
function clearCurrentStage(game: ReturnType<typeof createGame>, stage = stage3): { livesBeforeFinal: number; scoreBeforeFinal: number } {
  expect(moveUntil(game, stage.midBoss.triggerX + 5, () => !!bossOf(game, true))).toBe(true);
  const mid = bossOf(game, true)!;
  const expectedHp = stage.midBoss.hp ?? MID_BOSSES[stage.midBoss.kind].hp;
  expect(mid.hp).toBe(expectedHp);
  expect(mid.hpMax).toBe(expectedHp);
  clearRegularEnemies(game);
  frame();
  mid.alive = false;
  clearRegularEnemies(game);
  frame();
  expect(bossOf(game, true)).toBeUndefined();

  expect(moveUntil(game, stage.bossTrigger.x + 5, () => !!bossOf(game, false))).toBe(true);
  const finalBoss = bossOf(game, false)!;
  expect(finalBoss.hpMax).toBe(stage.bossHp);
  const livesBeforeFinal = gameState.lives;
  const scoreBeforeFinal = gameState.score;
  clearRegularEnemies(game);
  frame();
  finalBoss.alive = false;
  clearRegularEnemies(game);
  frame();
  return { livesBeforeFinal, scoreBeforeFinal };
}

function waitForStage(game: ReturnType<typeof createGame>, index: number): void {
  for (let i = 0; i < 300 && gameState.stageIndex !== index; i++) {
    clearRegularEnemies(game);
    frame();
  }
  expect(gameState.stageIndex).toBe(index);
}

describe('stage flow 2 -> 3 -> victory', () => {
  test('clearing stage 2 starts stage 3 with lives and score carried, and stage 3 victory ends the run', () => {
    const game = setup();
    frame();

    // clear stage 1 (boss picked with random = 0 -> first in the list)
    expect(clearCurrentStage(game, stage1).livesBeforeFinal).toBe(3);
    expect(gameState.screen).toBe('stage-clear');
    waitForStage(game, 1);
    expect(gameState.screen).toBe('playing');
    expect(gameState.lives).toBe(3);

    // lose one life in stage 2: a pit death respawns at the stage start with 2 lives
    const p = hero(game);
    p.invincible = false;
    p.invincibleTimer = 0;
    p.y = PIT_DEATH_Y - 1;
    clearRegularEnemies(game);
    frame();
    expect(gameState.lives).toBe(2);
    expect(gameState.stageIndex).toBe(1);
    const scoreAfterFirstClear = gameState.score;
    expect(scoreAfterFirstClear).toBeGreaterThan(0);

    const stage2Result = clearCurrentStage(game, stage2);
    expect(stage2Result.livesBeforeFinal).toBe(2);
    expect(gameState.screen).toBe('stage-clear');
    const expectedAfterClear = stage2Result.scoreBeforeFinal + 5000 + 1000 * 2;
    expect(gameState.score).toBe(expectedAfterClear);
    waitForStage(game, 2);
    expect(gameState.screen).toBe('playing');
    // lives and score carried into stage 3
    expect(gameState.lives).toBe(2);
    expect(gameState.score).toBe(expectedAfterClear);
    expect(gameState.prisonersTotal).toBe(stage3.prisoners.length);
    // stage 3 entities are loaded, with no boss yet
    expect(game.getEntities().some((e) => e.type === 'boss' && e.alive)).toBe(false);
    expect(game.getEntities().filter((e) => e.type === 'pickup')).toHaveLength(stage3.pickups.length);
    expect(game.getEntities().filter((e) => e.type === 'prisoner')).toHaveLength(stage3.prisoners.length);

    // stage 3 mid-boss uses its stage hp override (360, not celeng's 240)
    expect(moveUntil(game, stage3.midBoss.triggerX + 5, () => !!bossOf(game, true))).toBe(true);
    const mid = bossOf(game, true)!;
    expect(mid.midBoss).toBe('celeng');
    expect(mid.hp).toBe(360);
    expect(mid.hpMax).toBe(360);
    clearRegularEnemies(game);
    frame();
    expect(gameState.bossHpMax).toBe(360);

    // finish stage 3: mid-boss then final boss gives victory, never another stage-clear screen
    holdHeroAt(game, stage3.midBoss.triggerX + 5);
    clearRegularEnemies(game);
    frame();
    mid.alive = false;
    clearRegularEnemies(game);
    frame();
    expect(bossOf(game, true)).toBeUndefined();

    expect(moveUntil(game, stage3.bossTrigger.x + 5, () => !!bossOf(game, false))).toBe(true);
    const finalBoss = bossOf(game, false)!;
    expect(finalBoss.hpMax).toBe(stage3.bossHp);
    const scoreBeforeFinal = gameState.score;
    clearRegularEnemies(game);
    frame();
    finalBoss.alive = false;
    clearRegularEnemies(game);
    frame();
    expect(gameState.screen).toBe('victory');
    expect(gameState.stageIndex).toBe(2);
    expect(gameState.lives).toBe(2);
    expect(gameState.score).toBe(scoreBeforeFinal + 5000 + 1000 * 2);
  });
});
