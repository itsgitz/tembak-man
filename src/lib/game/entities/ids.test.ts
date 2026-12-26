import { test, expect } from 'bun:test';
import type { Entity } from '../types.js';
import { createBullet } from './bullet.js';
import { createGrenade } from './grenade.js';
import { createGround, createPlatform } from './terrain.js';
import { createPickup } from './pickup.js';
import { createPlayer } from './player.js';
import { createSoldier } from './enemies.js';
import { createBoss } from './boss.js';

// The renderer keeps one mesh per entity id. A repeated id hides the new entity and moves the old mesh.
test('ids never repeat across entity types in a long session', () => {
  const all: Entity[] = [
    createGround({ x: 0, y: 0, width: 200, height: 1 }),
    createPlatform({ x: 0, y: 4, width: 10, height: 1 }),
    createPickup(38, 1, 'machinegun'),
    createPlayer(5, 1), createSoldier(50, 1), createBoss(175, 1, 300, () => {}),
  ];
  for (let i = 0; i < 15000; i++) all.push(createBullet('bullet-player', 0, 1, 20, 0));
  for (let i = 0; i < 200; i++) all.push(createGrenade(0, 1, 8, 6));
  expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
});
