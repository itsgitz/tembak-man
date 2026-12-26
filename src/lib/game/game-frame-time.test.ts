import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';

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
  const times: number[] = [];
  const game = createGame(canvas, (_entities: Entity[], _alpha: number, _cameraX: number, frameMs: number) => {
    times.push(frameMs);
  }, { random: () => 0 });
  game.setHalfView(10);
  return { game, times };
}

/** Advances one rendered animation frame by `ms`. */
function frame(ms: number): void {
  now += ms;
  step(now);
}

function sumOverOneSecond(hz: number): number {
  const { game, times } = setup();
  game.start();
  frame(16); // first frame: no elapsed time
  times.length = 0;
  const n = hz;
  for (let i = 0; i < n; i++) frame(1000 / hz);
  game.stop();
  return times.reduce((a, b) => a + b, 0);
}

describe('render frame time', () => {
  test('frameMs sums to about 1000 ms over one real second at 60 Hz and 120 Hz', () => {
    for (const hz of [60, 120]) {
      const sum = sumOverOneSecond(hz);
      expect(Math.abs(sum - 1000), `${hz} Hz sum ${sum}`).toBeLessThan(20);
    }
  });

  test('the first frame reports 0 and a long gap is clamped to 50 ms', () => {
    const { game, times } = setup();
    game.start();
    frame(16);
    expect(times[0]).toBe(0);
    frame(5000);
    expect(times[1]).toBe(50);
    game.stop();
  });

  test('pausing adds no frame time, and the first frame after resume is 0', () => {
    const { game, times } = setup();
    game.start();
    frame(16);
    frame(16);
    const before = times.length;
    game.pause();
    for (let i = 0; i < 20; i++) frame(100);
    expect(times.length).toBe(before);
    game.resume();
    frame(60_000);
    expect(times[before]).toBe(0);
    frame(16);
    expect(times[before + 1]).toBe(16);
    game.stop();
  });

  test('stage-clear presentation renders also get the frame time', () => {
    const { game, times } = setup();
    game.start();
    frame(16);
    for (let i = 0; i < 400 && gameState.screen !== 'stage-clear'; i++) {
      const p = game.getEntities().find((e) => e.type === 'player' && e.alive);
      if (p) { p.x = 170; (p as any).invincible = true; }
      const boss = game.getEntities().find((e) => e.type === 'boss' && e.alive);
      if (boss) boss.alive = false;
      frame(16);
    }
    expect(gameState.screen).toBe('stage-clear');
    const before = times.length;
    frame(16);
    expect(times.length).toBe(before + 1);
    expect(times[times.length - 1]).toBe(16);
    game.stop();
  });
});
