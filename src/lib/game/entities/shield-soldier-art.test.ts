import { test, expect } from 'bun:test';
import { buildShieldSoldierFrames } from '../render/factories/shield-soldier-frames.js';
import { buildSoldierFrames } from '../render/factories/soldier-frames.js';

test('every shield soldier anim has frames of the same 80x52 size, distinct except the held ones', () => {
  const frames = buildShieldSoldierFrames();
  const expected = { idle: 4, walk: 8, windup: 4, bash: 2, recover: 4, die: 7, hit: 1 };
  for (const [anim, n] of Object.entries(expected)) {
    expect(frames[anim]).toHaveLength(n);
    for (const f of frames[anim]) {
      expect(f.w).toBe(80);
      expect(f.h).toBe(52);
    }
  }
  const sigs = Object.values(frames).flat().map((f) => Array.from(f.data).join(','));
  // held on purpose: the recover breath returns to its first pose, and the fallen body rests for 3 frames
  expect(new Set(sigs).size).toBe(sigs.length - 3);
});

test('soldier frames still build (unchanged file)', () => {
  expect(Object.keys(buildSoldierFrames())).toContain('idle');
});
