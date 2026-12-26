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
    platforms: [], background: [], spawns: [], pickups: [], prisoners: [],
    midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 },
    bossTrigger: { x: 165, lockCamera: true, bossSpawnX: 175, bossSpawnY: 1 },
    endGate: { x: 195, type: 'boss-cleared' }, bossHp: 300,
  };
}

describe('mid-boss validation', () => {
  test('a valid config passes', () => {
    expect(() => validateStage(base())).not.toThrow();
  });

  test('triggerX must be less than spawnX', () => {
    expect(() => validateStage({ ...base(), midBoss: { kind: 'celeng', triggerX: 115, spawnX: 115, spawnY: 1 } }))
      .toThrow(/midBoss triggerX/i);
  });

  test('the arena must lie on one ground segment with top spawnY', () => {
    // arena for spawn 115 is 98..132; ground ends at 120
    expect(() => validateStage({ ...base(), ground: [{ x: 0, width: 120, y: 0, height: 1 }] }))
      .toThrow(/mid-boss arena.*ground/i);
    // ground top at 0 is not spawnY 1
    expect(() => validateStage({ ...base(), midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 2 } }))
      .toThrow(/mid-boss arena/i);
    // even a split ground with no gap is not one segment
    expect(() => validateStage({
      ...base(),
      ground: [{ x: 0, width: 105, y: 0, height: 1 }, { x: 105, width: 95, y: 0, height: 1 }],
    })).toThrow(/mid-boss arena.*ground/i);
    expect(() => validateStage({
      ...base(),
      ground: [{ x: 0, width: 100, y: 0, height: 1 }, { x: 110, width: 90, y: 0, height: 1 }],
    })).toThrow(/mid-boss arena.*ground/i);
  });

  test('the arena must end before bossTrigger.x', () => {
    // arena 98..132; boss trigger at 132 is not after the arena
    expect(() => validateStage({ ...base(), bossTrigger: { ...base().bossTrigger, x: 132 } }))
      .toThrow(/arena.*bossTrigger/i);
    expect(() => validateStage({ ...base(), bossTrigger: { ...base().bossTrigger, x: 133 } }))
      .not.toThrow();
  });

  test('a regular spawn group inside the arena is rejected, including its whole group span', () => {
    expect(() => validateStage({
      ...base(),
      spawns: [{ x: 100, type: 'enemy-soldier', count: 1, formation: 'line' }],
    })).toThrow(/spawn.*inside the mid-boss arena/i);
    // group starts before the arena but its last member (x + 2) is inside
    expect(() => validateStage({
      ...base(),
      spawns: [{ x: 97, type: 'enemy-soldier', count: 2, formation: 'line' }],
    })).toThrow(/spawn.*inside the mid-boss arena/i);
    // group entirely before or after the arena passes
    expect(() => validateStage({
      ...base(),
      spawns: [
        { x: 90, type: 'enemy-soldier', count: 2, formation: 'line' },
        { x: 132, type: 'enemy-soldier', count: 1, formation: 'line' },
      ],
    })).not.toThrow();
  });

  test('a shield walk range inside the arena is rejected', () => {
    // shield at 95 walks 85..106, overlapping arena 98..132 while its spawn point is outside
    expect(() => validateStage({
      ...base(),
      spawns: [{ x: 95, type: 'enemy-shield', count: 1, formation: 'line' }],
    })).toThrow(/shield soldier.*mid-boss arena/i);
    // shield at 60 walks 50..71, clear of 98..132
    expect(() => validateStage({
      ...base(),
      spawns: [{ x: 60, type: 'enemy-shield', count: 1, formation: 'line' }],
    })).not.toThrow();
  });

  test('the shipped stages have valid mid-bosses and pass validation', () => {
    expect(() => validateStage(stage1)).not.toThrow();
    expect(() => validateStage(stage2)).not.toThrow();
    expect(stage1.midBoss).toEqual({ kind: 'celeng', triggerX: 109, spawnX: 114, spawnY: 1 });
    expect(stage2.midBoss).toEqual({ kind: 'bajaj', triggerX: 129, spawnX: 134, spawnY: 1 });
  });
});
