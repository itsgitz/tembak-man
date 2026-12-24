import { test, expect } from 'bun:test';
import { createSoldier, createTurret, createDrone, FLASH_MS } from './enemies.js';
import type { Entity, World } from '../types.js';

function makeWorld(entities: Entity[], spawned: Entity[] = []): World {
  return {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false },
    spawn: (e: Partial<Entity>) => { spawned.push(e as Entity); },
    kill: (e: Entity) => { e.alive = false; },
    emit: () => {},
    camera: { x: 0 },
  } as unknown as World;
}

function player(x: number): Entity {
  return { id: 1, type: 'player', x, y: 0, vx: 0, vy: 0, w: 1, h: 2, alive: true, mesh: null } as unknown as Entity;
}

test('soldier sets muzzleFlash when it fires and counts it down', () => {
  const s = createSoldier(5, 0);
  s.alert = true;
  const spawned: Entity[] = [];
  const world = makeWorld([player(6), s as unknown as Entity], spawned);
  s.shootTimer = 10;
  s.update(20, world);
  expect(spawned.length).toBe(1);
  expect(s.muzzleFlash).toBe(FLASH_MS);
  s.update(50, world);
  expect(s.muzzleFlash).toBe(FLASH_MS - 50);
});

test('turret sets muzzleFlash on fire and counts it down', () => {
  const t = createTurret(5, 0);
  const world = makeWorld([player(8), t as unknown as Entity]);
  t.shootTimer = 5;
  t.update(10, world);
  expect(t.muzzleFlash).toBe(FLASH_MS);
  t.update(FLASH_MS + 10, world);
  expect(t.muzzleFlash).toBeLessThanOrEqual(0);
});

test('drone sets muzzleFlash on fire', () => {
  const d = createDrone(5, 0);
  const world = makeWorld([d as unknown as Entity]);
  d.shootTimer = 5;
  d.update(10, world);
  expect(d.muzzleFlash).toBe(FLASH_MS);
});

test('no muzzleFlash before firing', () => {
  const t = createTurret(5, 0);
  const world = makeWorld([player(8), t as unknown as Entity]);
  t.update(10, world);
  expect(t.muzzleFlash).toBeUndefined();
});
