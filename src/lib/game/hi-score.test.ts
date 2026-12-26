import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { createBullet } from './entities/bullet.js';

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

describe('saved high score', () => {
  test('at game over the saved score is the score on screen, whatever was killed', () => {
    const store = new Map<string, string>();
    const before = g.localStorage;
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
    try {
      const { game } = setup();
      game.start();
      for (let i = 0; i < 5; i++) frame();
      const hero = () => game.getEntities().find((e) => e.type === 'player' && e.alive)!;
      // free the first prisoner: 300 points, which the old code saved as 100
      const prisoner = game.getEntities().find((e) => e.type === 'prisoner')!;
      hero().x = prisoner.x;
      hero().y = prisoner.y;
      for (let i = 0; i < 3; i++) frame();
      expect(gameState.score).toBe(300);
      for (let life = 0; life < 3; life++) {
        hero().y = -50;
        for (let i = 0; i < 3; i++) frame();
      }
      expect(gameState.screen).toBe('game-over');
      expect(store.get('tembakMan:hiScore')).toBe(String(gameState.score));
      game.stop();
    } finally {
      g.localStorage = before;
    }
  });

  test('points that arrive in the same tick as the last hit are saved too', () => {
    const store = new Map<string, string>();
    const before = g.localStorage;
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
    try {
      const { game } = setup();
      for (let i = 0; i < 5; i++) frame();
      for (let life = 0; life < 2; life++) {
        player(game).y = -50;
        for (let i = 0; i < 3; i++) frame();
      }
      // last life: an enemy bullet and a tied prisoner touch the hero in one tick
      const hero = player(game);
      const prisoner = game.getEntities().find((e) => e.type === 'prisoner')!;
      hero.x = prisoner.x - 4; // bring the camera there first, or the bullet is culled
      hero.y = prisoner.y;
      hero.invincible = true;
      hero.invincibleTimer = 60_000;
      for (let i = 0; i < 120; i++) frame();
      hero.x = prisoner.x;
      hero.y = prisoner.y;
      hero.invincible = false;
      hero.invincibleTimer = 0;
      game.getEntities().unshift(createBullet('bullet-enemy', hero.x + 0.3, hero.y + 0.8, 0.01, 0));
      frame();
      expect(gameState.screen).toBe('game-over');
      expect(gameState.score).toBe(300);
      expect(store.get('tembakMan:hiScore')).toBe('300');
      game.stop();
    } finally {
      g.localStorage = before;
    }
  });
});
