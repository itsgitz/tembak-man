import { test, expect, describe } from 'bun:test';
import { processCollisions, BULLET_DAMAGE } from './collision.js';
import { createPlayer } from '../entities/player.js';
import { createPickup } from '../entities/pickup.js';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';

function e(x: number, y: number, w: number, h: number, type: Entity['type']): Entity {
  return { id: Math.random(), type, x, y, vx: 0, vy: 0, w, h, alive: true, mesh: null, update: () => {} };
}

function run(entities: Entity[]) {
  const events: GameEvent[] = [];
  const kills: Entity[] = [];
  const world: World = {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, down: false },
    spawn: () => {},
    kill: (ent) => { ent.alive = false; kills.push(ent); },
    emit: (ev) => { events.push(ev); },
    camera: { x: 0 },
  };
  let lives = 3;
  processCollisions(world, {
    score: 0, lives,
    onScoreChange() {}, onLivesChange(n) { lives = n; }, onGameOver() {},
  });
  return { events, kills, lives };
}

describe('pickup collisions', () => {
  test('the player touching a crate takes its weapon and the crate is removed', () => {
    const p = createPlayer(5, 1);
    const crate = createPickup(5.2, 1, 'machinegun');
    const { events } = run([p, crate]);
    expect(p.weapon).toBe('machinegun');
    expect(p.ammo).toBe(100);
    expect(crate.alive).toBe(false);
    expect(events).toContainEqual({ type: 'pickup', x: crate.x, y: crate.y, weapon: 'machinegun' });
  });

  test('the pickup pair works the other way round too', () => {
    const p = createPlayer(5, 1);
    const crate = createPickup(5.2, 1, 'machinegun');
    run([crate, p]);
    expect(p.weapon).toBe('machinegun');
  });

  test('a crate of the same weapon adds ammo up to the limit', () => {
    const p = createPlayer(5, 1);
    p.weapon = 'machinegun';
    p.ammo = 150;
    run([p, createPickup(5, 1, 'machinegun')]);
    expect(p.ammo).toBe(200);
  });

  test('a crate works while the player is invincible', () => {
    const p = createPlayer(5, 1);
    p.invincible = true;
    p.invincibleTimer = 1000;
    run([p, createPickup(5, 1, 'machinegun')]);
    expect(p.weapon).toBe('machinegun');
  });

  test('enemies and their bullets ignore a crate', () => {
    const crate = createPickup(5, 1, 'machinegun');
    const soldier = e(5, 1, 1, 2, 'enemy-soldier');
    const bullet = e(5, 1, 0.4, 0.15, 'bullet-enemy');
    const grenade = e(5, 1, 0.4, 0.4, 'grenade');
    const { kills } = run([crate, soldier, bullet, grenade]);
    expect(crate.alive).toBe(true);
    expect(kills).not.toContain(crate);
  });

  test('a player bullet passing over a crate is not consumed by it', () => {
    const crate = createPickup(5, 1, 'machinegun');
    const shot = e(5, 1, 0.4, 0.15, 'bullet-player');
    run([crate, shot]);
    expect(crate.alive).toBe(true);
    expect(shot.alive).toBe(true);
  });
});

describe('boss damage per bullet', () => {
  test('a pistol bullet does 10 to the boss', () => {
    expect(BULLET_DAMAGE).toBe(10);
    const boss = Object.assign(e(10, 1, 3, 3, 'boss'), { hp: 100 });
    const shot = Object.assign(e(10, 2, 0.4, 0.15, 'bullet-player'), { damage: 10, weapon: 'pistol' });
    run([boss, shot]);
    expect(boss.hp).toBe(90);
  });

  test('a machine gun bullet does 6 to the boss', () => {
    const boss = Object.assign(e(10, 1, 3, 3, 'boss'), { hp: 100 });
    const shot = Object.assign(e(10, 2, 0.4, 0.15, 'bullet-player'), { damage: 6, weapon: 'machinegun' });
    run([boss, shot]);
    expect(boss.hp).toBe(94);
  });

  test('a bullet without damage still does the old 10', () => {
    const boss = Object.assign(e(10, 1, 3, 3, 'boss'), { hp: 100 });
    run([boss, e(10, 2, 0.4, 0.15, 'bullet-player')]);
    expect(boss.hp).toBe(90);
  });
});
