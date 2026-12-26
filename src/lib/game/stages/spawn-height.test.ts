import { test, expect, describe } from 'bun:test';
import { validateStage } from './validate.js';
import type { StageConfig } from './types.js';
import { stage1 } from './stage-1.js';
import { stage2 } from './stage-2.js';
import { PICKUP_W } from '../entities/pickup.js';
import { PRISONER_W } from '../entities/prisoner.js';

function baseConfig(): StageConfig {
  return {
    id: 1,
    name: 'Test',
    theme: 'jungle',
    bosses: ['komodo'],
    length: 200,
    cameraMinX: 0,
    cameraMaxX: 200,
    ground: [{ x: 0, width: 200, y: 0, height: 1 }],
    platforms: [{ x: 40, y: 4, width: 15, height: 1 }],
    background: [],
    spawns: [],
    pickups: [],
    prisoners: [],
    bossTrigger: { x: 165, lockCamera: true, bossSpawnX: 175, bossSpawnY: 0 },
    midBoss: { kind: 'celeng', triggerX: 110, spawnX: 115, spawnY: 1 },
    endGate: { x: 195, type: 'boss-cleared' },
    bossHp: 300,
  };
}

describe('spawn height (spawn.y)', () => {
  test('a spawn on a platform top, fully on it, passes', () => {
    const c = baseConfig();
    c.spawns = [{ x: 41, type: 'enemy-thrower', count: 1, formation: 'line', y: 5 }];
    expect(() => validateStage(c)).not.toThrow();
  });

  test('a spawn on the ground top (y 1) passes', () => {
    const c = baseConfig();
    c.spawns = [{ x: 30, type: 'enemy-thrower', count: 1, formation: 'line', y: 1 }];
    expect(() => validateStage(c)).not.toThrow();
  });

  test('a spawn at a height with no surface fails', () => {
    const c = baseConfig();
    c.spawns = [{ x: 41, type: 'enemy-thrower', count: 1, formation: 'line', y: 3 }];
    expect(() => validateStage(c)).toThrow(/does not stand/);
  });

  test('a spawn that hangs off the edge of its platform fails (full 0.8 width)', () => {
    const c = baseConfig();
    // platform spans 40..55; x 54.5 + 0.8 = 55.3 > 55
    c.spawns = [{ x: 54.5, type: 'enemy-thrower', count: 1, formation: 'line', y: 5 }];
    expect(() => validateStage(c)).toThrow(/does not stand/);
  });

  test('a spawn without y is not checked against surfaces', () => {
    const c = baseConfig();
    c.spawns = [{ x: 30, type: 'enemy-soldier', count: 1, formation: 'line' }];
    expect(() => validateStage(c)).not.toThrow();
  });

  test('both stages with their throwers pass validation', () => {
    expect(() => validateStage(stage1)).not.toThrow();
    expect(() => validateStage(stage2)).not.toThrow();
  });

  test('stage 1 and stage 2 each place two throwers', () => {
    for (const st of [stage1, stage2]) {
      expect(st.spawns.filter(s => s.type === 'enemy-thrower')).toHaveLength(2);
    }
  });

  test('no thrower stands closer than 2 units to a crate or a prisoner', () => {
    for (const st of [stage1, stage2]) {
      const throwers = st.spawns.filter(s => s.type === 'enemy-thrower');
      for (const t of throwers) {
        const items = [
          ...st.pickups.map(p => ({ x: p.x, w: PICKUP_W })),
          ...st.prisoners.map(p => ({ x: p.x, w: PRISONER_W })),
        ];
        for (const it of items) {
          const gap = Math.max(it.x - (t.x + 0.8), t.x - (it.x + it.w));
          expect(gap, `thrower x=${t.x} vs item x=${it.x}`).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});
