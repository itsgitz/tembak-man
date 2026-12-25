import { test, expect } from 'bun:test';
import { createPlayerMesh } from './player-mesh.js';
import type { AnimState } from './types.js';

// Regression: the run-bob table was read past its end after one run cycle, so a shot while running
// gave the torso and the muzzle flash a NaN position and they vanished.
for (const aimUp of [false, true]) {
  test(`torso and flash keep a finite position on a long shooting run (aimUp ${aimUp})`, () => {
    const mesh = createPlayerMesh();
    const { parts, animate } = mesh.userData;
    const local = { walkT: 0 };
    for (let tick = 0; tick < 300; tick++) {
      const state = {
        vx: 8, vy: 0, grounded: true, facingRight: true, muzzleFlash: 80, phase: 1, tMs: tick * 16.7, aimUp,
      } as AnimState;
      animate(mesh, parts, state, 16.7, local);
      for (const part of [parts.torso, parts.flash, parts.flashUp]) {
        expect(Number.isFinite(part.position.y)).toBe(true);
      }
    }
    expect(local.walkT).toBeGreaterThan(8);
  });
}
