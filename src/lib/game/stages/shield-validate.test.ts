import { test, expect, describe } from 'bun:test';
import { validateStage } from './validate.js';
import type { StageConfig } from './types.js';
import { stage1 } from './stage-1.js';
import { stage2 } from './stage-2.js';

function cfg(over: Partial<StageConfig>): StageConfig {
  return {
    id: 1, name: 'T', theme: 'jungle', bosses: ['komodo'], length: 200, cameraMinX: 0, cameraMaxX: 200,
    ground: [{ x: 0, width: 200, y: 0, height: 1 }], platforms: [], background: [],
    spawns: [], pickups: [], prisoners: [],
    bossTrigger: { x: 165, lockCamera: true, bossSpawnX: 175, bossSpawnY: 0 },
    midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 },
    endGate: { x: 195, type: 'boss-cleared' }, bossHp: 300, ...over,
  } as StageConfig;
}

describe('shield soldier placement', () => {
  test('a shield soldier with its whole walk range on one ground segment is valid', () => {
    expect(() => validateStage(cfg({ spawns: [{ x: 60, type: 'enemy-shield', count: 1, formation: 'line' }] }))).not.toThrow();
  });

  test('a walk range that runs off the ground segment is rejected', () => {
    const c = cfg({
      ground: [{ x: 0, width: 100, y: 0, height: 1 }, { x: 115, width: 85, y: 0, height: 1 }],
      spawns: [{ x: 100, type: 'enemy-shield', count: 1, formation: 'line' }],
    });
    expect(() => validateStage(c)).toThrow(/shield soldier/);
  });

  test('the shipped stages pass validation with their shield soldiers', () => {
    expect(() => validateStage(stage1)).not.toThrow();
    expect(() => validateStage(stage2)).not.toThrow();
    expect(stage1.spawns.some((s) => s.type === 'enemy-shield')).toBe(true);
    expect(stage2.spawns.some((s) => s.type === 'enemy-shield')).toBe(true);
  });
});
