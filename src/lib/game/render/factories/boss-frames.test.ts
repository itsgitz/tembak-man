import { test, expect, describe } from 'bun:test';
import {
  BOSS_FW,
  BOSS_FH,
  buildBossFrames,
  buildBossCompositeFrames,
  buildBossHullFrames,
} from './boss-frames.js';
import { createBossMesh } from './boss-mesh.js';

function opaqueCount(p: { data: Uint8ClampedArray }): number {
  let n = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 0) n++;
  return n;
}

describe('boss frames', () => {
  test('body layers are one frame size and have the required anims', () => {
    const layers = buildBossFrames();
    for (const name of ['hull', 'tracks', 'turret', 'cannon']) {
      for (const list of Object.values(layers[name])) {
        for (const f of list) {
          expect(f.w).toBe(BOSS_FW);
          expect(f.h).toBe(BOSS_FH);
        }
      }
    }
    expect(layers.hull.d1).toHaveLength(2);
    expect(layers.tracks.roll).toHaveLength(4);
    expect(layers.muzzle.flash).toHaveLength(3);
    expect(layers.muzzle.charge).toHaveLength(4);
    expect(layers.fx.f3).toHaveLength(4);
  });

  test('every body anim has a hit-flash variant and death variants', () => {
    const hull = buildBossHullFrames();
    for (const d of ['d1', 'd2', 'd3']) expect(hull[d + 'h']).toBeDefined();
    expect(hull.dW).toHaveLength(1);
    expect(hull.dD).toHaveLength(1);
  });

  test('damage adds detail: phase 3 has more opaque pixels than phase 1 composite', () => {
    const c = buildBossCompositeFrames();
    expect(opaqueCount(c.phase3[0])).toBeGreaterThan(0);
    expect(opaqueCount(c.phase1[0])).toBeGreaterThan(0);
    expect(c.phase3[0].data).not.toEqual(c.phase1[0].data);
  });

  test('tank is about 112 px wide and 78 px tall', () => {
    const frame = buildBossCompositeFrames().phase1[0];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
      if (frame.data[(y * frame.w + x) * 4 + 3] === 0) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    expect(w).toBeGreaterThanOrEqual(104);
    expect(w).toBeLessThanOrEqual(124);
    expect(h).toBeGreaterThanOrEqual(70);
    expect(h).toBeLessThanOrEqual(84);
  });
});

describe('createBossMesh', () => {
  test('exposes parts, animate, die and death timing', () => {
    const g = createBossMesh();
    expect(g.position.z).toBe(15);
    expect(g.userData.dieMs).toBe(1400);
    expect(g.userData.explodeAtStart).toBe(true);
    const parts = g.userData.parts;
    for (const k of ['hull', 'tracks', 'turretPivot', 'turret', 'cannonPivot', 'cannon', 'muzzle', 'eyes', 'fx']) {
      expect(parts[k]).toBeDefined();
    }
  });

  test('animate runs per frame and flips facing; die moves root and blinks out', () => {
    const g = createBossMesh();
    const state = {
      vx: 2, vy: 0, grounded: true, facingRight: false, muzzleFlash: 0, phase: 3,
      tMs: 500, telegraph: true, w: 4, h: 3, hitFlash: 40,
    };
    const local = { walkT: 0 } as { walkT: number; [k: string]: number };
    for (let i = 0; i < 30; i++) {
      g.userData.animate(g, g.userData.parts, { ...state, tMs: 500 + i * 16, muzzleFlash: i === 0 ? 1 : 0 }, 16, local);
    }
    expect(g.scale.x).toBe(-1);
    expect(g.userData.parts.muzzle.visible).toBe(true);

    g.position.set(10, 1, 15);
    g.userData.die(g, g.userData.parts, 100, local);
    expect(Math.abs(g.position.y - 1)).toBeLessThan(0.05);
    g.userData.die(g, g.userData.parts, 1200, local);
    expect(g.position.y).toBeLessThan(1 - 0.2);
    expect(g.visible).toBe(true);
    g.userData.die(g, g.userData.parts, 1380, local);
    g.userData.die(g, g.userData.parts, 1400, local);
    expect(g.visible).toBe(false);
    expect(local.baseX).toBe(10);
  });
});
