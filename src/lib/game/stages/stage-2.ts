import type { StageConfig } from './types.js';

export const stage2: StageConfig = {
  id: 2,
  name: 'Industrial Fortress',
  theme: 'industrial',
  bosses: ['truk'],
  length: 250,
  cameraMinX: 0,
  cameraMaxX: 250,
  ground: [
    { x: 0,   width: 100, y: 0, height: 1 },
    { x: 115, width: 135, y: 0, height: 1 },
  ],
  platforms: [
    { x: 60,  y: 4,  width: 12, height: 1 },
    { x: 100, y: 3,  width: 10, height: 1 }, // over pit
    { x: 145, y: 6,  width: 15, height: 1 },
    { x: 170, y: 4,  width: 8,  height: 1 },
  ],
  background: [
    { zDepth: 0, parallaxFactor: 0.2, color: 0x2a2a3e },
    { zDepth: 5, parallaxFactor: 0.5, color: 0x1a1a2e },
  ],
  pickups: [
    { x: 48, y: 1, weapon: 'machinegun' },
    { x: 62, y: 5, weapon: 'rocket' },
    { x: 118, y: 1, weapon: 'shotgun' },
    { x: 172, y: 5, weapon: 'rocket' },
    { x: 192, y: 1, weapon: 'machinegun' },
  ],
  prisoners: [
    { x: 69, y: 5, reward: { kind: 'weapon', weapon: 'rocket' } },
    { x: 90, y: 1, reward: { kind: 'grenades', count: 5 } },
    { x: 130, y: 1, reward: { kind: 'points', points: 1000 } },
    { x: 182, y: 1, reward: { kind: 'grenades', count: 5 } },
  ],
  vehicles: [{ x: 157, y: 1 }],
  spawns: [
    { x: 55,  type: 'enemy-soldier', count: 2, formation: 'line' },
    { x: 75,  type: 'enemy-turret',  count: 1, formation: 'line' },
    { x: 95,  type: 'enemy-drone',   count: 1, formation: 'line', altitude: 8 },
    { x: 110, type: 'enemy-turret',  count: 1, formation: 'line' },
    { x: 82,  type: 'enemy-shield', count: 1, formation: 'line' },
    { x: 168, type: 'enemy-soldier', count: 2, formation: 'spread' },
    { x: 187, type: 'enemy-shield', count: 1, formation: 'line' },
    { x: 156, type: 'enemy-drone',   count: 2, formation: 'staggered' },
    { x: 165, type: 'enemy-turret',  count: 1, formation: 'line' },
    { x: 175, type: 'enemy-soldier', count: 1, formation: 'line' },
    { x: 200, type: 'enemy-soldier', count: 2, formation: 'spread' },
    { x: 152, type: 'enemy-thrower', count: 1, formation: 'line', y: 7 },
    { x: 176, type: 'enemy-thrower', count: 1, formation: 'line', y: 5 },
  ],
  midBoss: { kind: 'bajaj', triggerX: 129, spawnX: 134, spawnY: 1 },
  bossTrigger: { x: 210, lockCamera: true, bossSpawnX: 220, bossSpawnY: 1 },
  endGate: { x: 245, type: 'boss-cleared' },
  bossHp: 500,
};
