import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { PIT_DEATH_Y } from './entities/player.js';

// Same harness as pause.test.ts: $state is identity, and rAF is a manual queue.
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

describe('weapon crates in a real run', () => {
  test('stage 1 starts with four crates in the level and the pistol in hand', () => {
    const { game } = setup();
    frame();
    const crates = game.getEntities().filter((e) => e.type === 'pickup');
    expect(crates.length).toBe(4);
    expect(gameState.weapon).toBe('pistol');
    expect(gameState.ammo).toBe(Infinity);
  });

  test('walking into a crate gives the machine gun and the HUD state follows', () => {
    const { game } = setup();
    frame();
    const crate = game.getEntities().find((e) => e.type === 'pickup') as any;
    player(game).x = crate.x - 0.2;
    frame();
    expect(player(game).weapon).toBe('machinegun');
    expect(gameState.weapon).toBe('machinegun');
    expect(gameState.ammo).toBe(100);
    expect(game.getEntities().some((e) => e.type === 'pickup' && !e.alive)).toBe(false);
    expect(game.getEntities().filter((e) => e.type === 'pickup').length).toBe(3);
  });

  test('a long machine gun burst keeps live player bullets under the mesh pool size', () => {
    const { game } = setup();
    game.setHalfView(20); // widest view the game uses
    frame();
    player(game).weapon = 'machinegun';
    player(game).ammo = 200;
    game.getActions().shoot = true;
    let peak = 0;
    for (let i = 0; i < 60 * 12; i++) {
      frame();
      const live = game.getEntities().filter((e) => e.type === 'bullet-player' && e.alive).length;
      if (live > peak) peak = live;
    }
    // the bullet mesh pool holds 40 machine gun tracers
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(40);
    expect(player(game).ammo).toBeLessThan(200);
  });

  test('ammo that runs out in a burst returns the pistol', () => {
    const { game } = setup();
    frame();
    player(game).weapon = 'machinegun';
    player(game).ammo = 3;
    game.getActions().shoot = true;
    for (let i = 0; i < 60 * 2; i++) frame();
    expect(player(game).weapon).toBe('pistol');
    expect(gameState.weapon).toBe('pistol');
    expect(gameState.ammo).toBe(Infinity);
  });

  test('a pit death returns the pistol', () => {
    const { game } = setup();
    frame();
    player(game).weapon = 'machinegun';
    player(game).ammo = 50;
    player(game).y = PIT_DEATH_Y - 1;
    frame();
    frame();
    expect(gameState.weapon).toBe('pistol');
    expect(gameState.ammo).toBe(Infinity);
  });
});
