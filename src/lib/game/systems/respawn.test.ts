import { createBullet } from '../entities/bullet.js';
import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from '../types.js';
import { pitRespawnX, RESPAWN_INVINCIBILITY_MS } from './respawn.js';
import { stage1 } from '../stages/stage-1.js';
import { stage2 } from '../stages/stage-2.js';
import { stage3 } from '../stages/stage-3.js';
import { PIT_DEATH_Y } from '../entities/player.js';

describe('pitRespawnX', () => {
  test('stage 1 has one full-width ground: no right edge before mid-stage, 195 at the end', () => {
    expect(pitRespawnX(stage1.ground, 73, 1)).toBe(5);
    expect(pitRespawnX(stage1.ground, 200, 1)).toBe(195);
  });

  test('stage 2 pit 100..115 returns on the ground before the pit', () => {
    expect(stage2.ground).toEqual([
      { x: 0, width: 100, y: 0, height: 1 },
      { x: 115, width: 135, y: 0, height: 1 },
    ]);
    // the platform at 100..110 over the pit does not count
    for (const deathX of [100, 105, 110, 114.9]) {
      expect(pitRespawnX(stage2.ground, deathX, 1)).toBe(95);
    }
    expect(pitRespawnX(stage2.ground, 0.5, 1)).toBe(5);
    // a wide hero still stays at least 1 unit past the segment start
    expect(pitRespawnX([{ x: 0, width: 4, y: 0, height: 1 }], 4, 1)).toBe(1);
  });

  test('stage 3 pits 70..76 and 176..192: the second uses the ground before it, not the platform', () => {
    expect(stage3.ground).toEqual([
      { x: 0, width: 70, y: 0, height: 1 },
      { x: 76, width: 100, y: 0, height: 1 },
      { x: 192, width: 88, y: 0, height: 1 },
    ]);
    for (const deathX of [70, 73, 75.9]) {
      expect(pitRespawnX(stage3.ground, deathX, 1)).toBe(65);
    }
    for (const deathX of [176, 181, 185, 191.9]) {
      expect(pitRespawnX(stage3.ground, deathX, 1)).toBe(171);
    }
    expect(pitRespawnX(stage3.ground, 0.5, 1)).toBe(5);
  });
});

// Same harness as stage-3-flow.test.ts: $state is identity, and rAF is a manual queue.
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

let createGame: typeof import('../game.js').createGame;
let gameState: typeof import('../state.svelte.js').gameState;
let now = 1000;

beforeEach(async () => {
  g.$state = (v: unknown) => v;
  g.requestAnimationFrame = (cb: (ts: number) => void) => { const id = nextId++; queue.set(id, cb); return id; };
  g.cancelAnimationFrame = (id: number) => { queue.delete(id); };
  queue = new Map();
  ({ createGame } = await import('../game.js'));
  ({ gameState } = await import('../state.svelte.js'));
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

function clearStage(game: ReturnType<typeof createGame>, stage = stage3): void {
  expect(moveUntil(game, stage.midBoss.triggerX + 5, () => !!bossOf(game, true))).toBe(true);
  const mid = bossOf(game, true)!;
  mid.alive = false;
  clearRegularEnemies(game);
  frame();
  expect(bossOf(game, true)).toBeUndefined();
  expect(moveUntil(game, stage.bossTrigger.x + 5, () => !!bossOf(game, false))).toBe(true);
  const finalBoss = bossOf(game, false)!;
  finalBoss.alive = false;
  clearRegularEnemies(game);
  frame();
}

describe('pit fall respawn in a run', () => {
  test('a fall in stage 3 returns the hero before that pit, one life less and invincible', () => {
    const game = setup();
    frame();
    clearStage(game, stage1);
    for (let i = 0; i < 300 && gameState.stageIndex !== 1; i++) { clearRegularEnemies(game); frame(); }
    expect(gameState.stageIndex).toBe(1);
    clearStage(game, stage2);
    for (let i = 0; i < 300 && gameState.stageIndex !== 2; i++) { clearRegularEnemies(game); frame(); }
    expect(gameState.stageIndex).toBe(2);

    clearRegularEnemies(game);
    const lives = gameState.lives;
    const old = hero(game);
    old.x = 72.5; // centre 73, in the first pit 70..76
    old.y = PIT_DEATH_Y - 1;
    frame();
    const respawned = hero(game);
    expect(respawned.id).not.toBe(old.id);
    expect(gameState.lives).toBe(lives - 1);
    expect(respawned.x).toBe(65);
    expect(respawned.x).toBeLessThan(70);
    expect(respawned.y).toBe(1);
    expect(respawned.facingRight).toBe(true);
    expect(respawned.invincible).toBe(true);
    expect(respawned.invincibleTimer).toBe(RESPAWN_INVINCIBILITY_MS);
    game.stop();
  });

  test('a hit and a fall in the same tick on the last life end the run once', () => {
    const game = setup();
    const ends: string[] = [];
    game.subscribe((e) => { if (e.type === 'game-over' || e.type === 'player-hit') ends.push(e.type); });
    frame();
    for (let life = 3; life > 1; life--) { hero(game).y = PIT_DEATH_Y - 1; frame(); }
    expect(gameState.lives).toBe(1);
    ends.length = 0;
    const last = hero(game);
    last.invincible = false;
    last.y = PIT_DEATH_Y - 1;
    game.getEntities().push(createBullet('bullet-enemy', last.x, last.y + 0.5, 0, 0, 1, 1));
    frame();
    expect(gameState.lives).toBe(0);
    expect(gameState.screen).toBe('game-over');
    expect(ends).toEqual(['player-hit', 'game-over']);
    game.stop();
  });
});
