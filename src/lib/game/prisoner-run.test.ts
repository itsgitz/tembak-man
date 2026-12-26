import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { REWARD_ARM_MS } from './entities/reward-item.js';

// Same harness as weapon-pickup.test.ts: $state is identity, and rAF is a manual queue.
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
  return { game };
}

function frame(ms = 16): void {
  now += ms;
  step(now);
}

const player = (game: { getEntities(): Entity[] }) => game.getEntities().find((e) => e.type === 'player' && e.alive) as any;
const prisoners = (game: { getEntities(): Entity[] }) => game.getEntities().filter((e) => e.type === 'prisoner' && e.alive) as any[];
const drops = (game: { getEntities(): Entity[] }) => game.getEntities().filter((e) => e.type === 'pickup' && e.alive) as any[];

describe('prisoners in a real run', () => {
  test('stage 1 starts with three tied prisoners and none freed', () => {
    const { game } = setup();
    frame();
    expect(prisoners(game).length).toBe(3);
    expect(prisoners(game).every((p) => p.prisonerState === 'tied')).toBe(true);
    expect(gameState.prisonersFreed).toBe(0);
    expect(gameState.prisonersTotal).toBe(3);
  });

  test('walking into a tied prisoner frees it once, adds 300 points and drops its reward', () => {
    const { game } = setup();
    frame();
    const scoreBefore = gameState.score;
    const pr = prisoners(game).find((p) => p.x === 98);
    player(game).x = pr.x - 0.5;
    frame();
    expect(pr.prisonerState).toBe('freed');
    expect(gameState.prisonersFreed).toBe(1);
    expect(gameState.score).toBe(scoreBefore + 300);
    const drop = drops(game).find((d) => d.reward?.kind === 'grenades');
    expect(drop).toBeDefined();
    expect(drop.armMs).toBe(REWARD_ARM_MS);
    // a second touch does nothing
    frame();
    expect(gameState.prisonersFreed).toBe(1);
    expect(gameState.score).toBe(scoreBefore + 300);
  });

  test('a dropped grenade bundle is taken after its arming delay and adds 5 grenades', () => {
    const { game } = setup();
    frame();
    const pr = prisoners(game).find((p) => p.x === 98);
    player(game).x = pr.x - 0.5;
    frame();
    const drop = drops(game).find((d) => d.reward?.kind === 'grenades');
    player(game).grenades = 2;
    // walk onto the bundle while still armed: nothing happens
    player(game).x = drop.x - 0.2;
    frame();
    expect(drop.alive).toBe(true);
    expect(player(game).grenades).toBe(2);
    // wait out the arming delay, then the touch takes it
    for (let t = 0; t < 40; t++) frame();
    player(game).x = drop.x - 0.2;
    frame();
    expect(drop.alive).toBe(false);
    expect(player(game).grenades).toBe(7);
  });

  test('a freed prisoner runs away and leaves the level', () => {
    const { game } = setup();
    frame();
    const pr = prisoners(game).find((p) => p.x === 98);
    player(game).x = pr.x - 0.5;
    frame();
    for (let t = 0; t < 60 * 5; t++) frame();
    expect(pr.alive).toBe(false);
  });

  test('the prisoner next to the hero is not hurt by the hero shooting it', () => {
    const { game } = setup();
    frame();
    const pr = prisoners(game).find((p) => p.x === 98);
    player(game).x = pr.x - 3;
    player(game).weapon = 'machinegun';
    player(game).ammo = 100;
    game.getActions().shoot = true;
    for (let t = 0; t < 30; t++) frame();
    expect(pr.prisonerState).toBe('tied');
    expect(pr.alive).toBe(true);
  });
});
