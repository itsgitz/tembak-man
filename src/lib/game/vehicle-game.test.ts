import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import type { Entity } from './types.js';
import { PIT_DEATH_Y, STAND_H } from './entities/player.js';
import { createVehicle, VEHICLE_W, VEHICLE_UP_MUZZLE_DX, VEHICLE_H, VEHICLE_HP, VEHICLE_SHELLS, type VehicleEntity } from './entities/vehicle.js';
import { createSoldier, createTurret, createDrone } from './entities/enemies.js';
import { createShieldSoldier } from './entities/shield-soldier.js';
import { createThrower } from './entities/thrower.js';
import { createPickup } from './entities/pickup.js';
import { createPrisoner } from './entities/prisoner.js';
import { stage1 } from './stages/stage-1.js';
import { stage2 } from './stages/stage-2.js';
import { stage3 } from './stages/stage-3.js';
import { validateStage } from './stages/validate.js';
import type { StageConfig } from './stages/types.js';
import { MID_BOSSES } from './mid-bosses.js';

// Same harness as the other game-flow tests: $state is identity, and rAF is a manual queue.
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

type Game = ReturnType<typeof setup>;
const hero = (game: Game) => game.getEntities().find((e) => e.type === 'player' && e.alive) as any;
const tankOf = (game: Game) => game.getEntities().find((e) => e.type === 'vehicle' && e.alive) as VehicleEntity | undefined;

function clearRegularEnemies(game: Game): void {
  for (const e of game.getEntities()) {
    if (e.type.startsWith('enemy-') || e.type === 'bullet-enemy' || e.type === 'grenade-enemy') e.alive = false;
  }
}

function addTank(game: Game, x?: number, y = 1): VehicleEntity {
  const p = hero(game);
  const v = createVehicle(x ?? p.x, y);
  game.getEntities().push(v);
  return v;
}

/** Boards the tank currently at the hero: needs the hero on the ground and a fresh up press. */
function boardTank(game: Game): VehicleEntity {
  const p = hero(game);
  p.onGround = true;
  p.y = 1;
  p.vy = 0;
  game.getActions().up = false;
  frame();
  game.getActions().up = true;
  frame();
  const v = tankOf(game);
  expect(p.vehicle).toBeDefined();
  game.getActions().up = false;
  return v!;
}

function collectEvents(game: Game): any[] {
  const events: any[] = [];
  game.subscribe((e) => events.push(e));
  return events;
}

describe('vehicle: get in and out', () => {
  test('up rising edge on the ground overlapping an empty tank boards it', () => {
    const game = setup();
    frame();
    const tank = addTank(game);
    const events = collectEvents(game);
    const p = hero(game);
    p.onGround = true;
    game.getActions().up = true;
    frame();
    expect(p.vehicle).toBe(tank);
    expect(tank.occupied).toBe(true);
    expect(p.w).toBe(VEHICLE_W);
    expect(p.h).toBe(VEHICLE_H);
    expect(p.x).toBe(tank.x);
    expect(p.y).toBe(tank.y);
    expect(events.some((e) => e.type === 'vehicle-enter')).toBe(true);
  });

  test('holding up while running past does not board; a fresh press after release does', () => {
    const game = setup();
    frame();
    const p = hero(game);
    p.onGround = true;
    game.getActions().up = true;
    frame(); // up was already held, no tank overlap yet
    const tank = addTank(game, p.x);
    p.y = 1;
    p.x = tank.x;
    frame();
    expect(p.vehicle).toBeNull();
    game.getActions().up = false;
    frame();
    game.getActions().up = true;
    frame();
    expect(p.vehicle).toBe(tank);
  });

  test('up + jump while grounded exits; the press does not jump the tank; re-entry works', () => {
    const game = setup();
    frame();
    const tank = addTank(game);
    boardTank(game);
    const events = collectEvents(game);
    const p = hero(game);
    tank.hp = 6;
    tank.shells = 4;
    game.getActions().up = true;
    game.getActions().jump = true;
    frame();
    expect(p.vehicle).toBeNull();
    expect(tank.occupied).toBe(false);
    expect(tank.alive).toBe(true);
    expect(tank.hp).toBe(6);
    expect(tank.shells).toBe(4);
    expect(p.w).toBe(1);
    expect(p.h).toBe(STAND_H);
    expect(p.x + p.w / 2).toBeCloseTo(tank.x + tank.w / 2, 6); // on top, in the middle
    expect(p.y).toBe(tank.y + tank.h);
    expect(p.vy).toBe(10);
    expect(p.onGround).toBe(false);
    expect(p.invincible).toBe(true);
    expect(p.invincibleTimer).toBeGreaterThan(0);
    expect(p.invincibleTimer).toBeLessThanOrEqual(800);
    expect(p.vy).not.toBe(10 + 1); // jump force is not applied again
    expect(events.some((e) => e.type === 'vehicle-exit')).toBe(true);
    // no up-aim shot or vehicle jump was emitted by the exit press
    expect(events.filter((e) => e.type === 'jump').length).toBe(0);
    // let the hero fall back, release up, then press up again to board
    clearRegularEnemies(game);
    game.getActions().up = false;
    for (let i = 0; i < 90; i++) { clearRegularEnemies(game); frame(); }
    expect(p.y).toBe(1); // landed on the ground by himself, still touching the tank
    game.getActions().up = true;
    frame();
    expect(p.vehicle).toBe(tank);
    expect(tank.hp).toBe(6);
  });

  test('hopping in and out does not give endless protection', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    let safe = 0;
    for (let i = 0; i < 900; i++) {
      clearRegularEnemies(game);
      if (p.vehicle) { game.getActions().up = true; game.getActions().jump = true; }
      else game.getActions().up = i % 2 === 0;
      frame();
      if (p.invincible) safe++;
    }
    expect(safe / 900).toBeLessThan(0.25);
  });

  test('boarding while shoot and grenade are pressed never uses the hero weapons', () => {
    const game = setup();
    frame();
    addTank(game);
    const p = hero(game);
    p.weapon = 'machinegun'; p.ammo = 100;
    frame();
    Object.assign(game.getActions(), { shoot: true, grenade: true, up: true });
    frame();
    expect(p.vehicle).not.toBeNull();
    expect(p.ammo).toBe(100);
    expect(p.grenades).toBe(10);
  });

  test('hero weapon, ammo and grenades are untouched while driving and return on exit', () => {
    const game = setup();
    frame();
    const p = hero(game);
    p.weapon = 'shotgun';
    p.ammo = 7;
    p.grenades = 3;
    p.knifeMs = 120;
    addTank(game);
    boardTank(game);
    game.getActions().shoot = true;
    game.getActions().grenade = true;
    for (let i = 0; i < 10; i++) frame();
    game.getActions().shoot = false;
    expect(p.weapon).toBe('shotgun');
    expect(p.ammo).toBe(7);
    expect(p.grenades).toBe(3);
    expect(p.knifeMs).toBe(0);
    game.getActions().up = true;
    game.getActions().jump = true;
    frame();
    expect(p.vehicle).toBeNull();
    expect(p.weapon).toBe('shotgun');
    expect(p.ammo).toBe(7);
    expect(p.grenades).toBe(3);
  });
});

describe('vehicle: driving and weapons', () => {
  test('speed 7, jump 10, down does nothing and no crouch or knife', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    game.getActions().right = true;
    game.getActions().down = true;
    frame();
    expect(p.vx).toBe(7);
    expect(p.facingRight).toBe(true);
    expect(p.crouching).toBe(false);
    expect(p.h).toBe(VEHICLE_H);
    game.getActions().down = false;
    game.getActions().shoot = true;
    frame();
    expect(p.knifeMs).toBe(0);
    expect(p.knifeStrike).toBe(false);
    game.getActions().shoot = false;
    game.getActions().jump = true;
    frame();
    expect(p.vy).toBeGreaterThan(9);
    expect(p.vy).toBeLessThanOrEqual(10);
    expect(p.onGround).toBe(false);
  });

  test('machine gun is unlimited, 120 ms cooldown, damage 5, speed 26, and hits a standing soldier', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    clearRegularEnemies(game);
    // keep hero still; put a soldier right in front
    const soldier = createSoldier(p.x + p.w + 2, 1);
    game.getEntities().push(soldier);
    game.getActions().shoot = true;
    let spawned: any[] | null = null;
    for (let i = 0; i < 3; i++) {
      frame();
      const bullets = game.getEntities().filter((e) => e.type === 'bullet-player') as any[];
      if (bullets.length > 0) { spawned = bullets; break; }
    }
    game.getActions().shoot = false;
    expect(spawned).not.toBeNull();
    const b = spawned![0];
    expect(b.damage).toBe(5);
    expect(b.weapon).toBe('machinegun');
    expect(Math.abs(b.vx)).toBe(26);
    // the bullet travels into the soldier and kills it; no ammo is spent anywhere
    for (let i = 0; i < 60 && soldier.alive; i++) frame();
    expect(soldier.alive).toBe(false);
    expect(p.weapon).toBe('pistol');
  });

  test('machine gun respects the 120 ms cadence', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    clearRegularEnemies(game);
    const events = collectEvents(game);
    game.getActions().shoot = true;
    for (let i = 0; i < 30; i++) frame(); // ~480 ms
    game.getActions().shoot = false;
    const shots = events.filter((e) => e.type === 'shoot' && e.weapon === 'machinegun').length;
    expect(shots).toBeGreaterThanOrEqual(3);
    expect(shots).toBeLessThanOrEqual(5);
  });

  test('cannon uses 1 shell, 1200 ms cooldown, blast radius 3 / damage 40, 18 speed, rocket look, and kills a standing soldier and a shielded soldier', () => {
    for (const kind of ['soldier', 'shield'] as const) {
      const game = setup();
      frame();
      addTank(game);
      boardTank(game);
      const p = hero(game);
      clearRegularEnemies(game);
      const enemy = kind === 'soldier' ? createSoldier(p.x + p.w + 3, 1) : createShieldSoldier(p.x + p.w + 3, 1);
      if (kind === 'shield') (enemy as any).shieldUp = true;
      game.getEntities().push(enemy);
      const events = collectEvents(game);
      game.getActions().grenade = true;
      frame();
      const rockets = game.getEntities().filter((e) => e.type === 'bullet-player' && (e as any).weapon === 'rocket') as any[];
      expect(rockets.length).toBe(1);
      const r = rockets[0];
      expect(r.blast).toEqual({ radius: 3, damage: 40 });
      expect(r.damage).toBe(0);
      expect(r.w).toBe(0.9);
      expect(r.h).toBe(0.35);
      expect(r.vx).toBe(18);
      expect(r.y).toBeGreaterThan(2.2);
      expect(r.y + r.h).toBeLessThan(2.8);
      expect(events.some((e) => e.type === 'shoot' && e.weapon === 'rocket')).toBe(true);
      expect(tankOf(game)!.shells).toBe(VEHICLE_SHELLS - 1);
      for (let i = 0; i < 40 && enemy.alive; i++) frame();
      expect(enemy.alive).toBe(false);
    }
  });

  test('cannon shells count down and stop at 0; the hero grenades are never used', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    const tank = tankOf(game)!;
    tank.shells = 2;
    clearRegularEnemies(game);
    const events = collectEvents(game);
    const fire = () => {
      game.getActions().grenade = true;
      frame();
      game.getActions().grenade = false;
      for (const e of game.getEntities()) if (e.type === 'bullet-player') e.alive = false;
    };
    fire();
    expect(tank.shells).toBe(1);
    for (let i = 0; i < 80; i++) { clearRegularEnemies(game); frame(); }
    fire();
    expect(tank.shells).toBe(0);
    for (let i = 0; i < 80; i++) { clearRegularEnemies(game); frame(); }
    fire();
    expect(tank.shells).toBe(0);
    expect(events.filter((e) => e.type === 'shoot' && e.weapon === 'rocket').length).toBe(2);
    expect(p.grenades).toBe(10);
  });

  test('aim up fires both guns straight up', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    clearRegularEnemies(game);
    game.getActions().up = true;
    game.getActions().shoot = true;
    frame();
    let upBullet = game.getEntities().find((e) => e.type === 'bullet-player' && (e as any).weapon === 'machinegun') as any;
    expect(upBullet.vx).toBe(0);
    expect(upBullet.vy).toBe(26);
    expect(upBullet.x + upBullet.w / 2).toBeCloseTo(p.x + p.w / 2 + VEHICLE_UP_MUZZLE_DX, 4);
    game.getActions().shoot = false;
    game.getActions().grenade = true;
    frame();
    const rocket = game.getEntities().find((e) => e.type === 'bullet-player' && (e as any).weapon === 'rocket') as any;
    expect(rocket.vx).toBe(0);
    expect(rocket.vy).toBe(18);
    expect(rocket.w).toBe(0.35);
    expect(rocket.h).toBe(0.9);
    expect(rocket.x + rocket.w / 2).toBeCloseTo(p.x + p.w / 2 + VEHICLE_UP_MUZZLE_DX, 4);
  });
});

describe('vehicle: damage, destruction and crushing', () => {
  test('a hit costs armour, not a life, and sets 800 ms invincibility', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    const tank = tankOf(game)!;
    clearRegularEnemies(game);
    const events = collectEvents(game);
    game.getEntities().push({ id: 90001, type: 'bullet-enemy', x: p.x + 0.5, y: p.y + 0.5, vx: 1, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update() {} });
    frame();
    expect(tank.hp).toBe(VEHICLE_HP - 1);
    expect(gameState.lives).toBe(3);
    expect(p.invincible).toBe(true);
    expect(p.invincibleTimer).toBeGreaterThan(700);
    expect(p.invincibleTimer).toBeLessThanOrEqual(800);
    expect(events.some((e) => e.type === 'vehicle-hit')).toBe(true);
    expect(events.some((e) => e.type === 'player-hit')).toBe(false);
    expect(events.some((e) => e.type === 'vehicle-exit')).toBe(false);
  });

  test('a second hit while invincible is ignored', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    const tank = tankOf(game)!;
    clearRegularEnemies(game);
    const addBullet = (id: number) => game.getEntities().push({ id, type: 'bullet-enemy', x: p.x + 0.5, y: p.y + 0.5, vx: 1, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update() {} });
    addBullet(90001);
    frame();
    addBullet(90002);
    frame();
    expect(tank.hp).toBe(VEHICLE_HP - 1);
  });

  test('at 0 hp the tank explodes and ejects the hero invincible for 2000 ms with no life lost, even with several hits in one tick', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    const tank = tankOf(game)!;
    tank.hp = 1;
    clearRegularEnemies(game);
    const events = collectEvents(game);
    const addBullet = (id: number, dx: number) => game.getEntities().push({ id, type: 'bullet-enemy', x: p.x + dx, y: p.y + 0.5, vx: 1, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update() {} });
    const startX = p.x;
    const startY = p.y;
    addBullet(90001, 0.3);
    addBullet(90002, 0.8);
    addBullet(90003, 1.3);
    frame();
    expect(tank.alive).toBe(false);
    expect(tankOf(game)).toBeUndefined();
    expect(p.vehicle).toBeNull();
    expect(p.alive).toBe(true);
    expect(p.w).toBe(1);
    expect(p.h).toBe(STAND_H);
    expect(p.y).toBe(startY + VEHICLE_H);
    expect(p.x + p.w / 2).toBeCloseTo(startX + VEHICLE_W / 2, 6);
    expect(p.vy).toBe(10);
    expect(p.onGround).toBe(false);
    expect(p.invincible).toBe(true);
    expect(p.invincibleTimer).toBe(2000);
    expect(gameState.lives).toBe(3);
    expect(events.filter((e) => e.type === 'vehicle-hit').length).toBe(1);
    expect(events.some((e) => e.type === 'vehicle-destroyed')).toBe(true);
    expect(events.some((e) => e.type === 'explosion' && e.kind === 'boss')).toBe(true);
    expect(events.some((e) => e.type === 'player-hit')).toBe(false);
    // lands safely and keeps the hero on foot
    for (let i = 0; i < 120; i++) { clearRegularEnemies(game); frame(); }
    const after = hero(game);
    expect(after.alive).toBe(true);
    expect(after.onGround).toBe(true);
    expect(after.vehicle).toBeNull();
    expect(gameState.lives).toBe(3);
  });

  test('crush kills soldier, shield soldier (shield up) and thrower with normal points even while invincible', () => {
    for (const [type, points] of [['soldier', 100], ['shield', 300], ['thrower', 200]] as const) {
      const game = setup();
      frame();
      addTank(game);
      boardTank(game);
      const p = hero(game);
      const tank = tankOf(game)!;
      clearRegularEnemies(game);
      const enemy = type === 'soldier' ? createSoldier(p.x + 1, 1)
        : type === 'shield' ? createShieldSoldier(p.x + 1, 1)
        : createThrower(p.x + 1, 1);
      if (type === 'shield') (enemy as any).shieldUp = true;
      game.getEntities().push(enemy);
      p.invincible = true;
      p.invincibleTimer = 800;
      const events = collectEvents(game);
      const scoreBoard = gameState.score;
      frame();
      expect(enemy.alive).toBe(false);
      expect(tank.hp).toBe(VEHICLE_HP);
      expect(gameState.score - scoreBoard).toBe(points);
      expect(events.some((e) => e.type === 'enemy-death')).toBe(true);
    }
  });

  test('turret and drone contact costs 1 armour through the normal path', () => {
    for (const kind of ['turret', 'drone'] as const) {
      const game = setup();
      frame();
      addTank(game);
      boardTank(game);
      const p = hero(game);
      const tank = tankOf(game)!;
      clearRegularEnemies(game);
      const enemy = kind === 'turret' ? createTurret(p.x + 1, 1) : createDrone(p.x + 1, 0);
      if (kind === 'drone') { enemy.x = p.x + 1; enemy.y = p.y + 0.5; enemy.vx = 0; }
      game.getEntities().push(enemy);
      frame();
      expect(tank.hp).toBe(VEHICLE_HP - 1);
      expect(enemy.alive).toBe(false); // the tank destroys it, so it cannot drain the armour
      expect(gameState.lives).toBe(3);
    }
  });
});

describe('vehicle: interactions', () => {
  test('a tank that drove off a ledge cannot jump or be left in mid-air', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    p.y = 6; p.vy = -3; // falling; onGround is still true from the last landing
    p.onGround = true;
    game.getActions().up = true;
    game.getActions().jump = true;
    frame();
    expect(p.vehicle).not.toBeNull();
    expect(p.vy).toBeLessThan(-3);
  });

  test('weapon crates are ignored while driving; prisoners are freed and grenade/points rewards are taken', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    clearRegularEnemies(game);
    const crate = createPickup(p.x + 1, 1, 'shotgun');
    const drop = createPickup(p.x + 1, 1, 'rocket');
    drop.reward = { kind: 'weapon', weapon: 'rocket' };
    game.getEntities().push(drop);
    const prisoner = createPrisoner(p.x + 2, 1, { kind: 'grenades', count: 5 });
    const reward = createPickup(p.x + 1, 1, 'pistol');
    reward.weapon = undefined;
    (reward as any).reward = { kind: 'points', points: 1000 };
    for (const e of [crate, prisoner, reward]) game.getEntities().push(e);
    const scoreBefore = gameState.score;
    frame();
    expect(crate.alive).toBe(true);
    expect(p.weapon).toBe('pistol');
    expect(prisoner.prisonerState).toBe('freed');
    // the grenades hop to the ground in front: drive over them
    game.getActions().right = true;
    for (let i = 0; i < 40; i++) { clearRegularEnemies(game); frame(); }
    expect(p.grenades).toBe(15); // the prisoner's drop
    expect(gameState.score - scoreBefore).toBe(1300); // prisoner 300, points item 1000
    expect(drop.alive).toBe(true);
    expect(p.weapon).toBe('pistol');
  });

  test('an empty tank takes no damage from bullets and blasts, and lets bullets pass', () => {
    const game = setup();
    frame();
    const p = hero(game);
    const tank = addTank(game, 20, 1);
    p.x = 0;
    const bullet = { id: 90001, type: 'bullet-player', x: tank.x + 0.5, y: tank.y + 1, vx: 20, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update() {} } as Entity;
    const ebullet = { id: 90002, type: 'bullet-enemy', x: tank.x + 0.5, y: tank.y + 1, vx: -10, vy: 0, w: 0.4, h: 0.15, alive: true, mesh: null, update() {} } as Entity;
    const grenade = { id: 90003, type: 'grenade-enemy', x: tank.x + 1, y: tank.y + 0.5, vx: 0, vy: 0, w: 0.4, h: 0.4, alive: true, mesh: null, detonate: true, update() {} } as Entity;
    game.getEntities().push(bullet, ebullet, grenade);
    const events = collectEvents(game);
    frame();
    expect(tank.alive).toBe(true);
    expect(tank.hp).toBe(VEHICLE_HP);
    expect(bullet.alive).toBe(true);
    expect(grenade.alive).toBe(false);
    expect(events.some((e) => e.type === 'player-hit')).toBe(false);
  });

  test('pit death while driving destroys the tank and respawns the hero on foot', () => {
    const game = setup();
    frame();
    addTank(game);
    boardTank(game);
    const p = hero(game);
    const tank = tankOf(game)!;
    clearRegularEnemies(game);
    p.y = PIT_DEATH_Y - 1;
    game.getActions().up = false;
    const events = collectEvents(game);
    frame();
    expect(events.some((e) => e.type === 'vehicle-destroyed')).toBe(true);
    expect(gameState.lives).toBe(2);
    expect(tank.alive).toBe(false);
    expect(tankOf(game)).toBeUndefined();
    const respawned = hero(game);
    expect(respawned).not.toBe(p);
    expect(respawned.vehicle).toBeNull();
    expect(respawned.w).toBe(1);
    expect(respawned.h).toBe(STAND_H);
    expect(gameState.vehicle).toBeNull();
  });

  test('a last-life pit death while driving clears the tank from the HUD state', () => {
    const game = setup();
    frame();
    for (let k = 0; k < 2; k++) { hero(game).y = PIT_DEATH_Y - 1; frame(); }
    addTank(game);
    boardTank(game);
    expect(gameState.vehicle).not.toBeNull();
    hero(game).y = PIT_DEATH_Y - 1;
    frame();
    expect(gameState.screen).toBe('game-over');
    expect(gameState.vehicle).toBeNull();
  });
});

describe('vehicle: stage data and validation', () => {
  function base(): StageConfig {
    return {
      id: 1, name: 'Test', theme: 'jungle', bosses: ['komodo'], length: 200,
      cameraMinX: 0, cameraMaxX: 200,
      ground: [{ x: 0, width: 200, y: 0, height: 1 }],
      platforms: [{ x: 40, y: 4, width: 15, height: 1 }],
      background: [], spawns: [], pickups: [], prisoners: [], vehicles: [],
      bossTrigger: { x: 165, lockCamera: true, bossSpawnX: 175, bossSpawnY: 1 },
      midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 },
      endGate: { x: 195, type: 'boss-cleared' }, bossHp: 300,
    };
  }

  test('stage 2 has one tank at x 157, y 1; no other stage has one', () => {
    expect(stage2.vehicles).toEqual([{ x: 157, y: 1 }]);
    expect(stage1.vehicles).toBeUndefined();
    expect(stage3.vehicles).toBeUndefined();
  });

  test('a valid tank passes; off-surface, hanging over an edge, after boss trigger, in the mid-boss arena and too close to crate/prisoner fail', () => {
    expect(() => validateStage({ ...base(), vehicles: [{ x: 20, y: 1 }] })).not.toThrow();
    expect(() => validateStage({ ...base(), vehicles: [{ x: 20, y: 2 }] })).toThrow(/vehicle/i);
    const c = base();
    c.ground = [{ x: 0, width: 20, y: 0, height: 1 }, { x: 30, width: 170, y: 0, height: 1 }];
    expect(() => validateStage({ ...c, midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 }, vehicles: [{ x: 18, y: 1 }] })).toThrow(/vehicle/i);
    expect(() => validateStage({ ...base(), vehicles: [{ x: 165, y: 1 }] })).toThrow(/vehicle/i);
    expect(() => validateStage({ ...base(), vehicles: [{ x: 113, y: 1 }] })).toThrow(/vehicle/i);
    expect(() => validateStage({ ...base(), pickups: [{ x: 18, y: 1, weapon: 'machinegun' }], vehicles: [{ x: 20, y: 1 }] })).toThrow(/vehicle/i);
    expect(() => validateStage({ ...base(), prisoners: [{ x: 18, y: 1, reward: { kind: 'points', points: 10 } }], vehicles: [{ x: 20, y: 1 }] })).toThrow(/vehicle/i);
    // a platform crate above the tank is not ground-level
    expect(() => validateStage({ ...base(), pickups: [{ x: 42, y: 5, weapon: 'machinegun' }], vehicles: [{ x: 40, y: 1 }] })).not.toThrow();
  });
});

describe('vehicle: stage 2 tank through the final boss to stage 3', () => {
  function holdHeroAt(game: Game, x: number): void {
    const p = hero(game);
    if (!p) return;
    p.x = x;
    p.y = 1;
    p.vx = 0;
    p.vy = 0;
    p.onGround = true;
    p.invincible = true;
    p.invincibleTimer = 100000;
    p.facingRight = true;
  }

  function moveUntil(game: Game, x: number, done: () => boolean, max = 900): boolean {
    for (let i = 0; i < max; i++) {
      holdHeroAt(game, x);
      clearRegularEnemies(game);
      frame();
      if (done()) return true;
    }
    return false;
  }

  function bossOf(game: Game, mid: boolean) {
    return game.getEntities().find((e) => e.type === 'boss' && e.alive && (mid ? !!(e as any).midBoss : !(e as any).midBoss)) as any;
  }

  function clearCurrentStage(game: Game, stage = stage1): void {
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
  }

  function waitForStage(game: Game, index: number): void {
    for (let i = 0; i < 400 && gameState.stageIndex !== index; i++) { clearRegularEnemies(game); frame(); }
    expect(gameState.stageIndex).toBe(index);
  }

  test('the stage 2 tank drives into the final arena, clamps by its width, fights the boss and stage 3 starts on foot', () => {
    const game = setup();
    frame();
    clearCurrentStage(game, stage1);
    expect(gameState.screen).toBe('stage-clear');
    waitForStage(game, 1);
    expect(gameState.screen).toBe('playing');

    // the stage 2 tank is created on the ground at x 157
    const followTank = tankOf(game)!;
    expect(followTank).toBeDefined();
    expect(followTank.x).toBe(157);
    expect(followTank.y).toBe(1);

    // board it
    const p = hero(game);
    p.invincible = false;
    p.invincibleTimer = 0;
    p.onGround = true;
    p.x = followTank.x;
    p.y = 1;
    p.vy = 0;
    game.getActions().up = false;
    frame();
    game.getActions().up = true;
    frame();
    expect(p.vehicle).toBe(followTank);
    expect(gameState.vehicle).toEqual({ hp: VEHICLE_HP, hpMax: VEHICLE_HP, shells: VEHICLE_SHELLS });
    game.getActions().up = false;

    // clear the mid-boss while driving
    const stage = stage2;
    expect(moveUntil(game, stage.midBoss.triggerX + 5, () => !!bossOf(game, true))).toBe(true);
    const mid = bossOf(game, true)!;
    expect(mid.hp).toBe(MID_BOSSES[stage.midBoss.kind].hp);
    mid.alive = false;
    clearRegularEnemies(game);
    frame();
    expect(bossOf(game, true)).toBeUndefined();

    // enter the final boss arena while still driving
    expect(moveUntil(game, stage.bossTrigger.x + 5, () => !!bossOf(game, false))).toBe(true);
    const boss = bossOf(game, false)!;
    expect(p.vehicle).toBe(followTank);
    expect(followTank.alive).toBe(true);

    // the tank is clamped by its width at both arena walls
    const arenaLeft = stage.bossTrigger.bossSpawnX - 22;
    const arenaRight = stage.bossTrigger.bossSpawnX + 22;
    const leftMin = arenaLeft + 3;
    const rightMax = arenaRight - 3 - VEHICLE_W;
    p.x = 10000;
    clearRegularEnemies(game);
    frame();
    expect(p.x).toBeCloseTo(rightMax, 5);
    expect(followTank.x).toBeCloseTo(rightMax, 5);
    p.x = -10000;
    clearRegularEnemies(game);
    frame();
    expect(p.x).toBeCloseTo(leftMin, 5);
    expect(followTank.x).toBeCloseTo(leftMin, 5);

    // cannon hits the boss in the arena
    p.x = 210;
    p.y = 1;
    p.vy = 0;
    p.onGround = true;
    boss.x = p.x + p.w + 0.2;
    boss.y = 1;
    frame();
    const bossHpBefore = boss.hp;
    game.getActions().grenade = true;
    frame();
    game.getActions().grenade = false;
    expect(boss.hp).toBe(bossHpBefore - 40);

    // kill the boss and stage 3 starts on foot with no tank
    clearRegularEnemies(game);
    frame();
    boss.alive = false;
    clearRegularEnemies(game);
    frame();
    expect(gameState.screen).toBe('stage-clear');
    waitForStage(game, 2);
    expect(gameState.screen).toBe('playing');
    expect(gameState.stageIndex).toBe(2);
    expect(tankOf(game)).toBeUndefined();
    expect(game.getEntities().some((e) => e.type === 'vehicle')).toBe(false);
    const nextHero = hero(game);
    expect(nextHero.vehicle).toBeNull();
    expect(nextHero.w).toBe(1);
    expect(nextHero.h).toBe(STAND_H);
    expect(gameState.vehicle).toBeNull();
  });
});
