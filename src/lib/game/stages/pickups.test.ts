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
    platforms: [{ x: 130, y: 3, width: 20, height: 1 }],
    background: [], spawns: [],
    bossTrigger: { x: 165, lockCamera: true, bossSpawnX: 175, bossSpawnY: 1 },
    midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 },
    endGate: { x: 195, type: 'boss-cleared' },
    bossHp: 300,
    pickups: [],
    prisoners: [],
  };
}

describe('stage pickups', () => {
  test('the real stages place every weapon, the rocket on a platform before the boss', () => {
    expect(stage1.pickups).toEqual([
      { x: 38, y: 1, weapon: 'machinegun' },
      { x: 104, y: 1, weapon: 'shotgun' },
      { x: 134, y: 4, weapon: 'machinegun' },
      { x: 146, y: 4, weapon: 'rocket' },
    ]);
    expect(stage2.pickups).toEqual([
      { x: 48, y: 1, weapon: 'machinegun' },
      { x: 62, y: 5, weapon: 'rocket' },
      { x: 118, y: 1, weapon: 'shotgun' },
      { x: 172, y: 5, weapon: 'rocket' },
      { x: 192, y: 1, weapon: 'machinegun' },
    ]);
  });

  test('each stage has at least one shotgun and one rocket crate', () => {
    for (const s of [stage1, stage2]) {
      expect(s.pickups.some((c) => c.weapon === 'shotgun')).toBe(true);
      expect(s.pickups.some((c) => c.weapon === 'rocket')).toBe(true);
    }
  });

  test('a crate on the ground and a crate on a platform top are valid', () => {
    expect(() => validateStage({ ...base(), pickups: [{ x: 10, y: 1, weapon: 'machinegun' }] })).not.toThrow();
    expect(() => validateStage({ ...base(), pickups: [{ x: 140, y: 4, weapon: 'machinegun' }] })).not.toThrow();
  });

  test('a crate off the ground and platform tops is rejected', () => {
    expect(() => validateStage({ ...base(), pickups: [{ x: 10, y: 2, weapon: 'machinegun' }] })).toThrow(/pickup/i);
    expect(() => validateStage({ ...base(), pickups: [{ x: 140, y: 3, weapon: 'machinegun' }] })).toThrow(/pickup/i);
  });

  test('a crate over a pit (no ground under it) is rejected', () => {
    const c = { ...base(), ground: [{ x: 0, width: 100, y: 0, height: 1 }], midBoss: { kind: 'celeng' as const, triggerX: 30, spawnX: 40, spawnY: 1 } };
    expect(() => validateStage({ ...c, pickups: [{ x: 150, y: 1, weapon: 'machinegun' }] })).toThrow(/pickup/i);
  });

  test('a crate that hangs past the edge of its surface is rejected', () => {
    // platform ends at x 150; a 1.4 wide crate at 149.5 would stick out
    expect(() => validateStage({ ...base(), pickups: [{ x: 149.5, y: 4, weapon: 'machinegun' }] })).toThrow(/pickup/i);
  });

  test('a crate outside the stage is rejected', () => {
    expect(() => validateStage({ ...base(), pickups: [{ x: 199.5, y: 1, weapon: 'machinegun' }] })).toThrow(/pickup/i);
  });

  test('a crate at or after the boss trigger is rejected', () => {
    expect(() => validateStage({ ...base(), pickups: [{ x: 165, y: 1, weapon: 'machinegun' }] })).toThrow(/pickup/i);
  });
});
