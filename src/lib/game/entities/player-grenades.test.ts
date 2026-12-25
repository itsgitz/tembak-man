import { test, expect, describe } from 'bun:test';
import { createPlayer, MAX_GRENADES } from './player.js';
import { createActionMap } from '../systems/input.js';
import { processCollisions } from '../systems/collision.js';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';

function makeWorld(entities: Entity[], events: GameEvent[] = []): World {
  const actions = createActionMap();
  return {
    entities,
    actions,
    spawn: (t) => { entities.push({ ...t, id: 0, alive: true, mesh: null, vx: 0, vy: 0, w: 1, h: 1, update() {} } as Entity); },
    kill: (e) => { e.alive = false; },
    emit: (ev) => { events.push(ev); },
    camera: { x: 0 },
  };
}

describe('grenade ammo', () => {
  test('a new player has MAX_GRENADES grenades and MAX_GRENADES is 10', () => {
    expect(MAX_GRENADES).toBe(10);
    expect(createPlayer(0, 0).grenades).toBe(MAX_GRENADES);
  });

  test('a throw uses one grenade and emits grenade-throw', () => {
    const p = createPlayer(0, 0);
    const events: GameEvent[] = [];
    const w = makeWorld([p], events);
    w.actions.grenade = true;
    p.update(16, w);
    expect(p.grenades).toBe(MAX_GRENADES - 1);
    expect(events.filter(e => e.type === 'grenade-throw')).toHaveLength(1);
  });

  test('at zero grenades a throw does nothing: no event, no cooldown, no grenade entity', () => {
    const p = createPlayer(0, 0);
    p.grenades = 0;
    const events: GameEvent[] = [];
    const entities: Entity[] = [p];
    const w = makeWorld(entities, events);
    w.actions.grenade = true;
    p.update(16, w);
    expect(p.grenades).toBe(0);
    expect(p.grenadeCooldown).toBe(0);
    expect(events.filter(e => e.type === 'grenade-throw')).toHaveLength(0);
    expect(entities.filter(e => e.type === 'grenade')).toHaveLength(0);
  });

  test('a throw with the cooldown running does not use a grenade', () => {
    const p = createPlayer(0, 0);
    const w = makeWorld([p]);
    w.actions.grenade = true;
    p.update(16, w);
    p.update(16, w);
    expect(p.grenades).toBe(MAX_GRENADES - 1);
  });

  test('a hit that costs a life refills grenades (bullet path)', () => {
    const p = createPlayer(0, 0);
    p.grenades = 2;
    const bullet: Entity = { id: 1, type: 'bullet-enemy', x: 0, y: 0, vx: 5, vy: 0, w: 1, h: 1, alive: true, mesh: null, update() {} };
    const entities: Entity[] = [p, bullet];
    const w = makeWorld(entities);
    processCollisions(w, { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} });
    expect(p.grenades).toBe(MAX_GRENADES);
  });

  test('a touch that costs a life refills grenades (enemy path)', () => {
    const p = createPlayer(0, 0);
    p.grenades = 0;
    const enemy: Entity = { id: 2, type: 'enemy-soldier', x: 0, y: 0, vx: 0, vy: 0, w: 1, h: 2, alive: true, mesh: null, update() {} };
    const w = makeWorld([p, enemy]);
    processCollisions(w, { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} });
    expect(p.grenades).toBe(MAX_GRENADES);
  });

  test('a hit during i-frames costs no life and does not refill', () => {
    const p = createPlayer(0, 0);
    p.grenades = 2;
    p.invincible = true;
    p.invincibleTimer = 1000;
    const bullet: Entity = { id: 1, type: 'bullet-enemy', x: 0, y: 0, vx: 5, vy: 0, w: 1, h: 1, alive: true, mesh: null, update() {} };
    processCollisions(makeWorld([p, bullet]), { score: 0, lives: 3, onScoreChange() {}, onLivesChange() {}, onGameOver() {} });
    expect(p.grenades).toBe(2);
  });
});
