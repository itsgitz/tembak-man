import { test, expect, describe } from 'bun:test';
import { validateStage } from './validate.js';
import type { StageConfig } from './types.js';
import { stage1 } from './stage-1.js';
import { stage2 } from './stage-2.js';

function base(): StageConfig {
  return {
    id: 1, name: 'Test', theme: 'jungle', bosses: ['komodo'], length: 200,
    cameraMinX: 0, cameraMaxX: 200,
    ground: [{ x: 0, width: 200, y: 0, height: 1 }],
    platforms: [{ x: 40, y: 4, width: 15, height: 1 }],
    background: [], spawns: [], pickups: [], prisoners: [],
    bossTrigger: { x: 165, lockCamera: true, bossSpawnX: 175, bossSpawnY: 1 },
    midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 },
    endGate: { x: 195, type: 'boss-cleared' }, bossHp: 300,
  };
}

const reward = { kind: 'points' as const, points: 1000 };

describe('stage prisoner data', () => {
  test('stage 1 has the three prisoners of the design', () => {
    expect(stage1.prisoners).toEqual([
      { x: 52, y: 5, reward: { kind: 'weapon', weapon: 'machinegun' } },
      { x: 98, y: 1, reward: { kind: 'grenades', count: 5 } },
      { x: 128, y: 1, reward: { kind: 'points', points: 1000 } },
    ]);
  });

  test('stage 2 has the four prisoners of the design', () => {
    expect(stage2.prisoners).toEqual([
      { x: 69, y: 5, reward: { kind: 'weapon', weapon: 'rocket' } },
      { x: 90, y: 1, reward: { kind: 'grenades', count: 5 } },
      { x: 130, y: 1, reward: { kind: 'points', points: 1000 } },
      { x: 182, y: 1, reward: { kind: 'grenades', count: 5 } },
    ]);
  });

  test('each real stage has at least three prisoners', () => {
    expect(stage1.prisoners.length).toBeGreaterThanOrEqual(3);
    expect(stage2.prisoners.length).toBeGreaterThanOrEqual(3);
  });

  test('a prisoner on a ground or platform top, clear of the others, is valid', () => {
    expect(() => validateStage({ ...base(), prisoners: [{ x: 10, y: 1, reward }] })).not.toThrow();
    expect(() => validateStage({ ...base(), prisoners: [{ x: 42, y: 5, reward }] })).not.toThrow();
  });

  test('a prisoner off the ground and platform tops is rejected', () => {
    expect(() => validateStage({ ...base(), prisoners: [{ x: 10, y: 2, reward }] })).toThrow(/prisoner/i);
    expect(() => validateStage({ ...base(), prisoners: [{ x: 42, y: 3, reward }] })).toThrow(/prisoner/i);
  });

  test('a prisoner over a pit or past the platform edge is rejected', () => {
    expect(() => validateStage({ ...base(), ground: [{ x: 0, width: 100, y: 0, height: 1 }], midBoss: { kind: 'celeng', triggerX: 30, spawnX: 40, spawnY: 1 }, prisoners: [{ x: 150, y: 1, reward }] })).toThrow(/prisoner/i);
    expect(() => validateStage({ ...base(), prisoners: [{ x: 54.5, y: 5, reward }] })).toThrow(/prisoner/i);
  });

  test('a prisoner after the boss trigger or outside the stage is rejected', () => {
    expect(() => validateStage({ ...base(), prisoners: [{ x: 170, y: 1, reward }] })).toThrow(/prisoner/i);
    expect(() => validateStage({ ...base(), length: 200, cameraMaxX: 200, prisoners: [{ x: 199.5, y: 1, reward }] })).toThrow(/prisoner/i);
  });

  test('a prisoner closer than one tile (2 units) to a crate or another prisoner is rejected', () => {
    const crate = { x: 10, y: 1, weapon: 'machinegun' as const };
    expect(() => validateStage({ ...base(), pickups: [crate], prisoners: [{ x: 12.5, y: 1, reward }] })).toThrow(/prisoner/i);
    expect(() => validateStage({ ...base(), pickups: [crate], prisoners: [{ x: 13.5, y: 1, reward }] })).not.toThrow();
    expect(() => validateStage({ ...base(), prisoners: [{ x: 10, y: 1, reward }, { x: 12, y: 1, reward }] })).toThrow(/prisoner/i);
    expect(() => validateStage({ ...base(), prisoners: [{ x: 10, y: 1, reward }, { x: 13, y: 1, reward }] })).not.toThrow();
  });
});
