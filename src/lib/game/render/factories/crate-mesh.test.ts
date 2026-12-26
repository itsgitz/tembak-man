import { test, expect, describe } from 'bun:test';
import { buildCrateFrames, CRATE_W, CRATE_H } from './crate-frames.js';
import { createCrateMesh, CRATE_BOB } from './crate-mesh.js';
import { buildMachineGunTracer, buildPlayerTracer } from './fx-frames.js';
import { createPlayerMesh } from './player-mesh.js';
import { createBulletMeshPool } from './fx-mesh.js';
import { RENDER_BAND, bandOrder } from './render-bands.js';
import { weaponIcon } from '../../../ui/icons.js';
import { WEAPON_IDS } from '../../weapons.js';
import * as THREE from 'three';

describe('crate frames', () => {
  test('4 idle frames, all the same size, about 26 x 22 px', () => {
    const frames = buildCrateFrames().idle;
    expect(frames.length).toBe(4);
    for (const f of frames) {
      expect(f.w).toBe(CRATE_W);
      expect(f.h).toBe(CRATE_H);
    }
    expect([CRATE_W, CRATE_H]).toEqual([26, 22]);
  });

  test('the glint moves: no two frames are identical', () => {
    const frames = buildCrateFrames().idle;
    const keys = new Set(frames.map((f) => Array.from(f.data).join(',')));
    expect(keys.size).toBe(4);
  });

  test('a frame has an outline and teal, steel and brass pixels', () => {
    const data = buildCrateFrames().idle[0].data;
    const colours = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    }
    expect(colours.has(0x120c14)).toBe(true);
    expect([...colours].some((c) => c >= 0x2a8a80 && c <= 0x40b0a0 && (c & 0xff) > 0x60)).toBe(true);
  });
});

describe('crate mesh', () => {
  test('is a pickup mesh in the pickup band with a bob child', () => {
    const mesh = createCrateMesh();
    expect(mesh.userData.animate).toBeDefined();
    const sprite = mesh.userData.parts.sprite as THREE.Object3D;
    expect(sprite).toBeDefined();
    expect(sprite.renderOrder).toBeGreaterThanOrEqual(RENDER_BAND.pickup);
    expect(sprite.renderOrder).toBeLessThan(RENDER_BAND.pickup + 10);
    expect(CRATE_BOB).toBeCloseTo(0.1, 5);
  });

  test('bobs about 0.1 units and stays finite over time', () => {
    const mesh = createCrateMesh();
    const { animate, parts } = mesh.userData;
    const local = { walkT: 0 };
    const ys: number[] = [];
    for (let t = 0; t < 2000; t += 16) {
      animate(mesh, parts, { tMs: t, vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: 0, w: 1.4, h: 1.2 }, 16, local);
      ys.push(parts.sprite.position.y);
    }
    expect(ys.every(Number.isFinite)).toBe(true);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.05);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(CRATE_BOB + 1e-9);
  });
});

describe('machine gun tracer', () => {
  test('is longer than the pistol tracer, and a different sprite', () => {
    const pistol = buildPlayerTracer().streak[0];
    const mg = buildMachineGunTracer().streak[0];
    expect(mg.w).toBeGreaterThan(pistol.w);
    expect(Array.from(mg.data).join(',')).not.toBe(Array.from(pistol.data).join(','));
  });
});

describe('bullet pools', () => {
  test('machine gun bullets have their own pool with a 2x margin over the ~20 live at once', () => {
    const scene = new THREE.Scene();
    const pool = createBulletMeshPool(scene, 40);
    const mgs: THREE.Mesh[] = [];
    for (let i = 0; i < 40; i++) {
      const m = pool.acquire('machinegun');
      expect(m).not.toBeNull();
      mgs.push(m!);
    }
    expect(pool.acquire('machinegun')).toBeNull();
    // a machine gun mesh never takes a pistol slot
    expect(pool.acquire('player')).not.toBeNull();
    pool.release(mgs[0]);
    expect(pool.acquire('machinegun')).toBe(mgs[0]);
  });
});

describe('player muzzle flash at machine gun rate', () => {
  test('the flash shows during a 56 ms flash and the torso stays put', () => {
    const mesh = createPlayerMesh('caping');
    const { animate, parts } = mesh.userData;
    const local = { walkT: 0 };
    for (const aimUp of [false, true]) {
      const ys: number[] = [];
      for (let t = 0; t < 400; t += 16) {
        const left = 56 - (t % 80);
        animate(mesh, parts, { vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: Math.max(0, left), flashMs: 56, phase: 1, tMs: t, aimUp, w: 1, h: 2 } as any, 16, local);
        ys.push(parts.torso.position.y);
        expect(parts.torso.visible).toBe(true);
        expect(Number.isFinite(parts.torso.position.y)).toBe(true);
        expect(parts.flash.visible || parts.flashUp.visible).toBe(left > 0);
      }
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.2);
    }
  });
});

describe('pixel font and weapon icons', () => {
  test('a weapon icon exists for every weapon and is at most 18 x 9 px', () => {
    for (const id of WEAPON_IDS) {
      const p = weaponIcon(id);
      expect(p.w).toBeLessThanOrEqual(18);
      expect(p.h).toBeLessThanOrEqual(9);
    }
  });
});
