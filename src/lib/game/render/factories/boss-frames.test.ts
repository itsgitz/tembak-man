import { test, expect, describe } from 'bun:test';
import { BOSS_FW, BOSS_FH, buildBossFrames, buildBossCompositeFrames, buildBossHullFrames, buildBossMuzzleFrames, BOSS_MUZZLE_PX, BOSS_FLASH_PX } from './boss-frames.js';
import { createBossMesh } from './boss-mesh.js';
import { TANK_BOSS_KINDS, DEFAULT_BOSS, type TankBossKind } from '../../bosses.js';
import type { Pix } from '../pixel/pix.js';
import { BOSS_SKINS } from './bosses/index.js';

function opaqueCount(p: Pix): number {
  let n = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 0) n++;
  return n;
}

function alphaAt(p: Pix, x: number, y: number): number {
  return p.data[(y * p.w + x) * 4 + 3];
}

/** Bounding box of opaque pixels in a frame. */
function bounds(frame: Pix) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
    if (alphaAt(frame, x, y) === 0) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

function composite(kind: TankBossKind, phase: number): Pix {
  return buildBossCompositeFrames(kind)[`phase${phase}`][0];
}

describe('boss frames (all kinds)', () => {
  for (const kind of TANK_BOSS_KINDS) {
    test(`${kind}: body layers share one frame size and have the required anims`, () => {
      const layers = buildBossFrames(kind);
      for (const name of ['hull', 'tracks', 'turret', 'cannon', 'eyes', 'fx']) {
        for (const list of Object.values(layers[name])) {
          for (const f of list) {
            expect(f.w).toBe(BOSS_FW);
            expect(f.h).toBe(BOSS_FH);
          }
        }
      }
      expect(layers.hull.d1).toHaveLength(2);
      expect(layers.tracks.roll).toHaveLength(4);
      expect(layers.tracks.still).toHaveLength(1);
      expect(layers.fx.f3).toHaveLength(4);
      for (const eye of ['eyes', 'hot', 'broken', 'brokenhot']) expect(layers.eyes[eye]).toHaveLength(2);
    });

    test(`${kind}: every body anim has a hit-flash variant and death variants`, () => {
      const hull = buildBossHullFrames(kind);
      for (const d of ['d1', 'd2', 'd3']) expect(hull[d + 'h']).toBeDefined();
      expect(hull.dW).toHaveLength(1);
      expect(hull.dD).toHaveLength(1);
    });

    test(`${kind}: the composite is not clipped at the left, right or top edge`, () => {
      for (const phase of [1, 2, 3]) {
        const b = bounds(composite(kind, phase));
        expect(b.minX).toBeGreaterThan(0);
        expect(b.maxX).toBeLessThan(BOSS_FW - 1);
        expect(b.minY).toBeGreaterThan(0);
      }
    });

    test(`${kind}: damage adds detail: phase 3 differs from phase 1 and is not empty`, () => {
      expect(opaqueCount(composite(kind, 1))).toBeGreaterThan(0);
      expect(opaqueCount(composite(kind, 3))).toBeGreaterThan(0);
      expect(composite(kind, 3).data).not.toEqual(composite(kind, 1).data);
    });

    test(`${kind}: phase 3 eyes look broken in the live layer, not only in fx`, () => {
      const layers = buildBossFrames(kind);
      expect(layers.eyes.broken[0].data).not.toEqual(layers.eyes.eyes[0].data);
      expect(layers.eyes.brokenhot[0].data).not.toEqual(layers.eyes.hot[0].data);
    });

    test(`${kind}: the muzzle is opaque at the fixed muzzle position`, () => {
      const flash = buildBossMuzzleFrames().flash[0];
      const cx = Math.floor(BOSS_FLASH_PX / 2);
      expect(alphaAt(flash, cx, cx)).toBe(255);
      expect(BOSS_MUZZLE_PX.x).toBeGreaterThan(0);
    });

    test(`${kind}: the boss mesh plays its stepping cycle only while moving`, () => {
      const g = createBossMesh(kind);
      const local = { walkT: 0 } as { walkT: number; [k: string]: number };
      const base = { vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: 0, phase: 1, tMs: 0, telegraph: false, hitFlash: 0 };
      g.userData.animate(g, g.userData.parts, base, 16, local);
      expect(g.userData.parts.tracks.curAnim).toBe('still');
      g.userData.animate(g, g.userData.parts, { ...base, vx: 3, tMs: 16 }, 16, local);
      expect(g.userData.parts.tracks.curAnim).toBe('roll');
      g.userData.animate(g, g.userData.parts, { ...base, vx: 0, tMs: 32 }, 16, local);
      expect(g.userData.parts.tracks.curAnim).toBe('still');
    });

    test(`${kind}: the phase 3 mesh shows the broken eye`, () => {
      const g = createBossMesh(kind);
      const local = { walkT: 0 } as { walkT: number; [k: string]: number };
      g.userData.animate(g, g.userData.parts, { vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: 0, phase: 3, tMs: 0, telegraph: false, hitFlash: 0 }, 16, local);
      expect(g.userData.parts.eyes.curAnim).toBe('broken');
    });
  }

  test('the kinds differ from each other in every phase', () => {
    for (const phase of [1, 2, 3]) {
      const frames = TANK_BOSS_KINDS.map((k) => composite(k, phase).data);
      for (let i = 0; i < frames.length; i++) for (let j = i + 1; j < frames.length; j++) {
        expect(frames[i]).not.toEqual(frames[j]);
      }
    }
  });

  test('the default boss is the truck', () => {
    expect(DEFAULT_BOSS).toBe('truk');
  });
});

describe('damage fire', () => {
  test.each([...TANK_BOSS_KINDS])('%s: no flame burns at ground level', (kind: TankBossKind) => {
    for (const phase of [2, 3] as const) for (let f = 0; f < 4; f++) {
      const p = BOSS_SKINS[kind].fx(phase, f);
      for (let y = BOSS_FH - 10; y < BOSS_FH; y++) for (let x = 0; x < BOSS_FW; x++) {
        expect(p.get(x, y)[3]).toBe(0);
      }
    }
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
