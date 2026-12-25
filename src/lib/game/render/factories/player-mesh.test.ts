import { test, expect, describe } from 'bun:test';
import { createPlayerMesh } from './player-mesh.js';
import type { AnimState } from './types.js';
import { HERO_IDS, DEFAULT_HERO } from '../../heroes.js';

// Regression: the run-bob table was read past its end after one run cycle, so a shot while running
// gave the torso and the muzzle flash a NaN position and they vanished.
for (const hero of HERO_IDS) {
  for (const aimUp of [false, true]) {
    test(`${hero}: torso and flash keep a finite position on a long shooting run (aimUp ${aimUp})`, () => {
      const mesh = createPlayerMesh(hero);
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
}

describe('player mesh heroes', () => {
  test('default hero is caping and the mesh records its hero', () => {
    expect(createPlayerMesh().userData.hero).toBe(DEFAULT_HERO);
    expect(DEFAULT_HERO).toBe('caping');
    for (const hero of HERO_IDS) expect(createPlayerMesh(hero).userData.hero).toBe(hero);
  });

  test('each hero has its own torso sheet (no shared cache entry)', () => {
    const sheets = HERO_IDS.map((h) => createPlayerMesh(h).userData.parts.torso.sheet);
    expect(new Set(sheets).size).toBe(HERO_IDS.length);
  });
});
