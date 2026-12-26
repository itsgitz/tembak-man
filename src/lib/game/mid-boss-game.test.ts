import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import type { GameEvent } from './events.js';
import { createSoldier } from './entities/enemies.js';
import { createBullet } from './entities/bullet.js';
import { createGrenade } from './entities/grenade.js';
import { PIT_DEATH_Y } from './entities/player.js';
import { MID_BOSS_POINTS, MID_BOSSES } from './mid-bosses.js';
import { BOSS_NAMES } from './bosses.js';
import { stage1 } from './stages/stage-1.js';
import { stage2 } from './stages/stage-2.js';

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

const player = (game: { getEntities(): Entity[] }) =>
  game.getEntities().find((e) => e.type === 'player' && e.alive) as any;

/** Moves the hero (invincible) until `done` is true or `max` frames pass. */
function advanceTo(game: ReturnType<typeof createGame>, x: number, done: () => boolean, max = 400): boolean {
  for (let i = 0; i < max; i++) {
    const p = player(game);
    if (p) { p.x = x; p.invincible = true; }
    frame();
    if (done()) return true;
  }
  return false;
}

function clearRegularEnemies(game: ReturnType<typeof createGame>): void {
  for (const e of game.getEntities()) {
    if (e.type.startsWith('enemy-') || e.type === 'bullet-enemy' || e.type === 'grenade-enemy') e.alive = false;
  }
}

function toMidBoss(game: ReturnType<typeof createGame>): Entity {
  const ok = advanceTo(game, 108, () => game.getEntities().some((e) => e.type === 'boss' && !!e.midBoss && e.alive));
  expect(ok).toBe(true);
  return game.getEntities().find((e) => e.type === 'boss' && !!e.midBoss && e.alive)!;
}

describe('mid-boss in a real run', () => {
  test('trigger builds the arena, names the HUD, locks the player/camera and quietly removes regular enemies outside', () => {
    const { game, events } = setup();
    frame();
    const ents = game.getEntities();
    const outsideLeft = createSoldier(5, 1);
    const outsideRight = createSoldier(140, 1);
    const inside = createSoldier(110, 1);
    ents.push(outsideLeft, outsideRight, inside);
    const scoreBefore = gameState.score;
    advanceTo(game, 108, () => game.getEntities().some((e) => e.type === 'boss' && !!e.midBoss && e.alive));
    const mid = game.getEntities().find((e) => e.type === 'boss' && e.midBoss && e.alive)!;
    expect(mid.type).toBe('boss');
    expect(mid.midBoss).toBe('celeng');
    expect((mid as Entity & { hp: number }).hp).toBe(MID_BOSSES.celeng.hp);
    expect((mid as Entity & { hpMax: number }).hpMax).toBe(MID_BOSSES.celeng.hp);
    expect(gameState.bossName).toBe('CELENG');
    expect(gameState.bossHp).toBe(MID_BOSSES.celeng.hp);
    expect(gameState.bossHpMax).toBe(MID_BOSSES.celeng.hp);
    expect(events.filter((e) => e.type === 'mid-boss-start')).toHaveLength(1);
    expect(events.some((e) => e.type === 'boss-phase')).toBe(false);
    // removed quietly: no points, no death events, inside one stays
    expect(outsideLeft.alive).toBe(false);
    expect(outsideRight.alive).toBe(false);
    expect(inside.alive).toBe(true);
    expect(gameState.score).toBe(scoreBefore);
    expect(events.some((e) => e.type === 'enemy-death')).toBe(false);
    // arena is [97, 131], hero walls have a 3-unit margin
    const p = player(game);
    p.invincible = true;
    p.x = 50;
    frame();
    expect(p.x).toBeGreaterThanOrEqual(97 + 3 - 0.01);
    p.x = 200;
    frame();
    expect(p.x).toBeLessThanOrEqual(131 - 3 + 0.01);
    // camera stays inside the arena
    expect(game.getCameraX()).toBeGreaterThanOrEqual(97);
    expect(game.getCameraX()).toBeLessThanOrEqual(131);
    // final boss has not spawned yet
    expect(game.getEntities().some((e) => e.type === 'boss' && !e.midBoss && e.alive)).toBe(false);
  });

  test('a pit death during the mid-boss respawns inside and keeps the arena', () => {
    const { game } = setup();
    frame();
    const mid = toMidBoss(game);
    const livesBefore = gameState.lives;
    const oldId = player(game).id;
    player(game).y = PIT_DEATH_Y - 1;
    frame();
    const respawned = player(game);
    expect(respawned.id).not.toBe(oldId);
    expect(gameState.lives).toBe(livesBefore - 1);
    expect(respawned.x).toBeGreaterThanOrEqual(97);
    expect(respawned.x).toBeLessThanOrEqual(97 + 3 + 0.01);
    expect(mid.alive).toBe(true);
    expect(gameState.bossHpMax).toBe(MID_BOSSES.celeng.hp);
    respawned.invincible = true;
    respawned.x = 20;
    frame();
    expect(respawned.x).toBeGreaterThanOrEqual(97 + 3 - 0.01);
  });

  test('regular spawning pauses while the mid-boss lives and resumes after its defeat', () => {
    const { game } = setup();
    frame();
    game.setHalfView(26);
    advanceTo(game, 108, () => game.getEntities().some((e) => e.type === 'boss' && !!e.midBoss && e.alive));
    const dronesAt140 = () => game.getEntities().some((e) => e.type === 'enemy-drone' && Math.abs(e.x - 140) < 0.01);
    for (let i = 0; i < 30; i++) { player(game).invincible = true; frame(); }
    expect(dronesAt140()).toBe(false);
    // kill the mid-boss: the way opens and pending spawns run again
    const mid = game.getEntities().find((e) => e.type === 'boss' && e.midBoss && e.alive)! as Entity & { hp: number };
    mid.hp = 10;
    game.getEntities().push(createBullet('bullet-player', mid.x + 0.5, mid.y + 0.5, 0, 0, 1, 1, { damage: 10 }));
    frame();
    expect(game.getEntities().some((e) => e.type === 'boss' && e.alive)).toBe(false);
    expect(dronesAt140()).toBe(true);
  });

  test('a bullet kill and a grenade kill give the same mid-boss points and no stage clear', () => {
    for (const mode of ['bullet', 'grenade'] as const) {
      const { game, events } = setup();
      frame();
      toMidBoss(game);
      clearRegularEnemies(game);
      frame();
      const mid = game.getEntities().find((e) => e.type === 'boss' && e.midBoss && e.alive)! as Entity & { hp: number };
      const before = gameState.score;
      if (mode === 'bullet') {
        mid.hp = 10;
        game.getEntities().push(createBullet('bullet-player', mid.x + 0.5, mid.y + 0.5, 0, 0, 1, 1, { damage: 10 }));
      } else {
        mid.hp = 50;
        const grenade = createGrenade(mid.x + 0.5, mid.y + 0.5, 0, 0);
        grenade.fuse = 1;
        game.getEntities().push(grenade);
      }
      frame();
      frame();
      expect(mid.alive, mode).toBe(false);
      expect(gameState.score - before, mode).toBe(MID_BOSS_POINTS);
      expect(gameState.screen, mode).toBe('playing');
      expect(gameState.stageIndex, mode).toBe(0);
      expect(gameState.bossHp, mode).toBe(0);
      expect(gameState.bossHpMax, mode).toBe(0);
      expect(gameState.bossName, mode).toBe('');
      expect(events.filter((e) => e.type === 'mid-boss-defeat'), mode).toHaveLength(1);
      expect(events.some((e) => e.type === 'boss-phase'), mode).toBe(false);
      // the arena is released
      const p = player(game);
      p.invincible = true;
      p.x = 140;
      frame();
      expect(p.x, mode).toBeGreaterThanOrEqual(139.9);
    }
  });

  test('after the mid-boss, the final boss triggers with a full bar and clears the stage once; next stage resets the mid-boss', () => {
    const { game, events } = setup();
    frame();
    toMidBoss(game);
    clearRegularEnemies(game);
    frame();
    // kill the mid-boss
    const mid = game.getEntities().find((e) => e.type === 'boss' && e.midBoss && e.alive)! as Entity & { hp: number };
    mid.hp = 10;
    game.getEntities().push(createBullet('bullet-player', mid.x + 0.5, mid.y + 0.5, 0, 0, 1, 1, { damage: 10 }));
    frame();
    frame();
    expect(game.getEntities().some((e) => e.type === 'boss' && e.alive)).toBe(false);

    // advance to the final boss trigger (x 165)
    const triggered = advanceTo(game, 170, () => game.getEntities().some((e) => e.type === 'boss' && !e.midBoss && e.alive));
    expect(triggered).toBe(true);
    const finalBoss = game.getEntities().find((e) => e.type === 'boss' && !e.midBoss && e.alive)! as Entity & { hp: number; hpMax: number };
    expect(finalBoss.w).toBe(4);
    expect(gameState.bossName).toBe(BOSS_NAMES.komodo);
    expect(gameState.bossHp).toBe(stage1.bossHp);
    expect(gameState.bossHpMax).toBe(stage1.bossHp);
    expect(events.filter((e) => e.type === 'boss-phase')).toHaveLength(1);
    expect(events.some((e) => e.type === 'mid-boss-start')).toBe(true);

    clearRegularEnemies(game);
    frame();
    const lives = gameState.lives;
    const before = gameState.score;
    finalBoss.hp = 10;
    game.getEntities().push(createBullet('bullet-player', finalBoss.x + 0.5, finalBoss.y + 0.5, 0, 0, 1, 1, { damage: 10 }));
    frame();
    expect(finalBoss.alive).toBe(false);
    expect(gameState.screen).toBe('stage-clear');
    expect(gameState.score - before).toBe(5000 + 1000 * lives);
    // clearing once: score does not change while the stage-clear screen counts down
    const afterKill = gameState.score;
    for (let i = 0; i < 5; i++) frame();
    expect(gameState.score).toBe(afterKill);
    expect(gameState.screen).toBe('stage-clear');

    // next stage starts with all mid-boss state reset
    for (let i = 0; i < 230; i++) frame();
    expect(gameState.stageIndex).toBe(1);
    expect(gameState.screen).toBe('playing');
    expect(gameState.bossHp).toBe(0);
    expect(gameState.bossHpMax).toBe(0);
    expect(gameState.bossName).toBe('');
    expect(game.getEntities().some((e) => e.type === 'boss' && e.alive)).toBe(false);
    // stage 2 mid-boss is the bajaj and appears at its trigger
    const ok = advanceTo(game, 128, () => game.getEntities().some((e) => e.type === 'boss' && !!e.midBoss && e.alive));
    expect(ok).toBe(true);
    const stage2Mid = game.getEntities().find((e) => e.type === 'boss' && !!e.midBoss && e.alive)!;
    expect(stage2Mid.midBoss).toBe('bajaj');
    expect(gameState.bossName).toBe('BAJAJ');
    expect(gameState.bossHpMax).toBe(MID_BOSSES.bajaj.hp);
    // stage2 mid-boss trigger x is 129 as configured
    expect(stage2.midBoss.triggerX).toBe(129);
  });

  test('restarting resets all mid-boss state', () => {
    const { game } = setup();
    frame();
    const before = toMidBoss(game);
    game.start();
    frame();
    expect(gameState.stageIndex).toBe(0);
    expect(gameState.screen).toBe('playing');
    expect(gameState.bossHp).toBe(0);
    expect(gameState.bossHpMax).toBe(0);
    expect(gameState.bossName).toBe('');
    expect(game.getEntities().some((e) => e.type === 'boss' && e.alive)).toBe(false);
    const after = toMidBoss(game);
    expect(after.id).not.toBe(before.id);
    expect(after.midBoss).toBe('celeng');
    expect(gameState.bossName).toBe('CELENG');
    expect(gameState.bossHpMax).toBe(MID_BOSSES.celeng.hp);
  });
});

describe('boss and hero die in the same tick', () => {
  test('game over stands, and the saved run still counts the final boss points', () => {
    const { game, events } = setup();
    expect(advanceTo(game, 109, () => events.some((e) => e.type === 'mid-boss-start'))).toBe(true);
    for (const e of game.getEntities()) if (e.type === 'boss') e.alive = false;
    frame();
    const finalBoss = () => game.getEntities().find((e) => e.type === 'boss' && !e.midBoss && e.alive);
    expect(advanceTo(game, 168, () => { clearRegularEnemies(game); return !!finalBoss(); }, 900)).toBe(true);
    const boss = finalBoss()!;
    const score = gameState.score;
    // last life: the hero touches a boss that is already dying from a bullet in the same pass
    for (let i = 0; i < 2; i++) { // two hits leave one life
      const p = player(game); p.invincible = false; p.x = boss.x; p.y = boss.y;
      frame();
      expect(gameState.lives).toBe(2 - i);
    }
    const p = player(game);
    p.invincible = false; p.x = boss.x; p.y = boss.y;
    (boss as any).hp = 1;
    game.getEntities().push(createBullet('bullet-player', boss.x + 1, boss.y + 1, 0, 0));
    frame();
    expect(gameState.lives).toBe(0);
    expect(boss.alive).toBe(false);
    expect(gameState.screen).toBe('game-over');
    expect(gameState.score).toBe(score + 5000);
    game.stop();
  });
});

describe('mid-boss: around the fight', () => {
  test('its bullets and grenades vanish when it dies', () => {
    const { game, events } = setup();
    expect(advanceTo(game, 109, () => events.some((e) => e.type === 'mid-boss-start'))).toBe(true);
    const shot = createBullet('bullet-enemy', 112, 3, 0, 0);
    game.getEntities().push(shot);
    frame();
    expect(shot.alive).toBe(true);
    for (const e of game.getEntities()) if (e.type === 'boss') e.alive = false;
    frame();
    expect(shot.alive).toBe(false);
    game.stop();
  });

  test('it does not enter in the tick that ends the game', () => {
    const { game, events } = setup();
    // bring the camera just short of the trigger, on the last life
    expect(advanceTo(game, 105, () => { clearRegularEnemies(game); return game.getCameraX() > 107.9; }, 900)).toBe(true);
    for (let i = 0; i < 2; i++) {
      const p = player(game); p.invincible = false;
      game.getEntities().push(createBullet('bullet-enemy', p.x, p.y + 1, 1, 0));
      frame();
    }
    expect(gameState.lives).toBe(1);
    // jump the hero ahead so the camera passes 109 at the end of this tick; the next tick is the fatal one
    const p = player(game); p.invincible = true; p.x = 125; p.facingRight = true;
    frame();
    expect(game.getCameraX()).toBeGreaterThanOrEqual(109);
    expect(events.some((e) => e.type === 'mid-boss-start')).toBe(false);
    p.invincible = false; p.invincibleTimer = 0;
    game.getEntities().push(createBullet('bullet-enemy', p.x, p.y + 1, 1, 0));
    frame();
    expect(gameState.screen).toBe('game-over');
    expect(events.some((e) => e.type === 'mid-boss-start')).toBe(false);
    game.stop();
  });
});
