import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { stage1 } from './stages/stage-1.js';

// $state is a Svelte rune: outside the compiler it is a plain identity function
const g = globalThis as any;
const saved = {
  $state: g.$state,
  requestAnimationFrame: g.requestAnimationFrame,
  cancelAnimationFrame: g.cancelAnimationFrame,
};

// manual rAF queue: step(ts) runs every callback scheduled before the call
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

function setup(random: () => number = () => 0) {
  const win = new EventTarget();
  const canvas: any = { ownerDocument: { defaultView: win } };
  let renders = 0;
  const game = createGame(canvas, () => { renders++; }, { random });
  game.setHalfView(10);
  return { game, win, renders: () => renders };
}

function frame(ms = 16): void {
  now += ms;
  step(now);
}

function key(win: EventTarget, type: 'keydown' | 'keyup', key: string): void {
  win.dispatchEvent(Object.assign(new Event(type), { key }));
}

const snapshot = (game: { getEntities(): Entity[]; getCameraX(): number }) => ({
  cam: game.getCameraX(),
  ents: game.getEntities().map((e) => [e.id, e.type, e.x, e.y, e.vx, e.vy, e.alive]),
});

const player = (game: { getEntities(): Entity[] }) => game.getEntities().find((e) => e.type === 'player' && e.alive) as any;

describe('pause and resume', () => {
  test('while paused nothing moves, the camera stays, and onRender is not called', () => {
    const { game, win, renders } = setup();
    game.start();
    for (let i = 0; i < 30; i++) frame();
    key(win, 'keydown', 'ArrowRight');
    for (let i = 0; i < 30; i++) frame();
    game.pause();
    const before = snapshot(game);
    const rendersBefore = renders();
    for (let i = 0; i < 300; i++) frame();
    expect(snapshot(game)).toEqual(before);
    expect(renders()).toBe(rendersBefore);
    expect(gameState.paused).toBe(true);
  });

  test('a long pause causes no jump forward on resume', () => {
    const { game } = setup();
    game.start();
    for (let i = 0; i < 10; i++) frame();
    game.pause();
    frame(60_000);
    game.resume();
    const p = player(game);
    let updates = 0;
    const original = p.update;
    p.update = (dt: number, w: any) => { updates++; original.call(p, dt, w); };
    frame(60_000); // first frame after resume: no elapsed time is counted
    frame(16);
    expect(updates).toBeLessThanOrEqual(1);
    expect(gameState.paused).toBe(false);
  });

  test('held keys are released by pause and by resume; jump pressed during pause does not fire', () => {
    const { game, win } = setup();
    game.start();
    for (let i = 0; i < 30; i++) frame(); // on the ground, so a jump would really fire
    expect(player(game).onGround).toBe(true);
    key(win, 'keydown', 'ArrowRight');
    expect(game.getActions().right).toBe(true);
    game.pause();
    expect(game.getActions().right).toBe(false);

    key(win, 'keydown', ' ');
    expect(game.getActions().jump).toBe(true);
    game.resume();
    expect(game.getActions().jump).toBe(false);
    expect(game.getActions().right).toBe(false);

    const p = player(game);
    for (let i = 0; i < 5; i++) frame();
    expect(p.vy).toBe(0);
    expect(p.y).toBe(1);

    // the same key does jump when the run is not paused
    key(win, 'keydown', ' ');
    for (let i = 0; i < 5; i++) frame();
    expect(p.y).toBeGreaterThan(1);
  });

  test('pause before start, after stop, and on game over do nothing', () => {
    const { game, win } = setup();
    game.pause();
    expect(gameState.paused).toBe(false);

    game.start();
    game.stop();
    game.pause();
    expect(gameState.paused).toBe(false);
    expect(queue.size).toBe(0);

    const second = setup();
    second.game.start();
    // fall in a pit until the three lives are gone
    for (let i = 0; i < 10 && gameState.screen !== 'game-over'; i++) {
      const p = player(second.game);
      if (p) p.y = -10;
      frame();
    }
    expect(gameState.screen).toBe('game-over');
    second.game.pause();
    expect(gameState.paused).toBe(false);
    second.game.stop();
    void win;
  });

  test('pausing twice keeps the pause; one resume ends it', () => {
    const { game } = setup();
    game.start();
    game.pause();
    game.pause();
    expect(gameState.paused).toBe(true);
    game.resume();
    expect(gameState.paused).toBe(false);
    game.resume();
    expect(gameState.paused).toBe(false);
  });

  test('stop clears the pause and schedules no further frame', () => {
    const { game } = setup();
    game.start();
    game.pause();
    game.stop();
    expect(gameState.paused).toBe(false);
    expect(queue.size).toBe(0);
  });
});

/** Walk the hero to the boss trigger and kill the boss; returns once stage-clear is on screen. */
function reachStageClear(game: ReturnType<typeof createGame>): void {
  for (let i = 0; i < 2000 && gameState.screen !== 'stage-clear'; i++) {
    const p = player(game);
    if (p) { p.x = Math.min(p.x + 2, stage1.cameraMaxX - 3); p.invincible = 10_000; }
    // the boss is spawned at its trigger; a dead boss ends the stage
    const boss = game.getEntities().find((e) => e.type === 'boss' && e.alive);
    if (boss) boss.alive = false;
    frame();
  }
}

describe('pause during stage clear', () => {
  test('pausing freezes the stage-clear countdown; resume continues it', () => {
    const { game } = setup();
    game.start();
    reachStageClear(game);
    expect(gameState.screen).toBe('stage-clear');
    expect(gameState.stageIndex).toBe(0);

    game.pause();
    for (let i = 0; i < 500; i++) frame();
    expect(gameState.screen).toBe('stage-clear');
    expect(gameState.stageIndex).toBe(0);

    game.resume();
    for (let i = 0; i < 400 && gameState.stageIndex === 0; i++) frame();
    expect(gameState.stageIndex).toBe(1);
    expect(gameState.screen).toBe('playing');
    game.stop();
  });

  test('stop during stage clear never starts stage 2', () => {
    const { game } = setup();
    game.start();
    reachStageClear(game);
    expect(gameState.screen).toBe('stage-clear');
    game.stop();
    for (let i = 0; i < 400; i++) frame();
    expect(gameState.stageIndex).toBe(0);
    expect(queue.size).toBe(0);
  });
});
