import { describe, test, expect } from 'bun:test';
import * as THREE from 'three';
import { BAND_SPAN, RENDER_BAND, bandOrder, bandRanges } from './render-bands.js';
import { createPlayerMesh } from './player-mesh.js';
import { createSoldierMesh, createTurretMesh, createDroneMesh } from './enemy-meshes.js';
import { createBossMesh } from './boss-mesh.js';
import { createMidBossMesh } from './mid-boss-mesh.js';
import { createCapungMesh } from './capung-mesh.js';
import { createGrenadeMesh } from './grenade-mesh.js';
import { createPrisonerMesh } from './prisoner-mesh.js';
import { createRewardMesh } from './reward-mesh.js';
import { createEndGateMesh } from './gate-mesh.js';
import { createGroundMesh, createPlatformMesh } from './terrain-mesh.js';
import { createShadowPool } from './shadow-mesh.js';
import { createFXPool, createBulletMeshPool } from './fx-mesh.js';
import { createBackground } from './background-mesh.js';
import { createVehicleMesh } from './vehicle-mesh.js';

/** renderOrder of every Mesh under obj (including obj itself). */
function orders(obj: THREE.Object3D): number[] {
  const out: number[] = [];
  obj.traverse((o) => { if (o instanceof THREE.Mesh) out.push(o.renderOrder); });
  return out;
}

function inBand(name: keyof typeof RENDER_BAND, values: number[]): void {
  const base = RENDER_BAND[name];
  expect(values.length).toBeGreaterThan(0);
  for (const v of values) {
    expect(v >= base && v < base + BAND_SPAN).toBe(true);
  }
}

describe('render bands', () => {
  test('bands do not overlap and each spans BAND_SPAN values', () => {
    const ranges = bandRanges();
    for (let i = 1; i < ranges.length; i++) {
      expect(ranges[i - 1].to <= ranges[i].from).toBe(true);
    }
    for (const r of ranges) expect(r.to - r.from).toBe(BAND_SPAN);
  });

  test('band order is the documented chain: background < terrain < gate < pickup < boss < turret < soldier < drone < vehicle < player < vehicleFront < grenade < bullet < fx < foreground', () => {
    const chain = ['background', 'terrain', 'gate', 'pickup', 'prisoner', 'boss', 'turret', 'soldier', 'drone', 'vehicle', 'player', 'vehicleFront', 'grenade', 'bullet', 'fx', 'foreground'] as const;
    for (let i = 1; i < chain.length; i++) {
      expect(RENDER_BAND[chain[i - 1]] < RENDER_BAND[chain[i]]).toBe(true);
    }
  });

  test('bandOrder rejects offsets outside the band', () => {
    expect(bandOrder(RENDER_BAND.boss, 0)).toBe(RENDER_BAND.boss);
    expect(() => bandOrder(RENDER_BAND.boss, BAND_SPAN)).toThrow();
    expect(() => bandOrder(RENDER_BAND.boss, -1)).toThrow();
  });

  test('every factory mesh sits inside its own band', () => {
    const scene = new THREE.Scene();

    inBand('player', orders(createPlayerMesh()));
    inBand('soldier', orders(createSoldierMesh()));
    inBand('turret', orders(createTurretMesh()));
    inBand('drone', orders(createDroneMesh()));
    inBand('vehicle', orders(createVehicleMesh()));
    inBand('boss', orders(createBossMesh('komodo')));
    inBand('boss', orders(createBossMesh('kumbang')));
    inBand('boss', orders(createMidBossMesh('celeng')));
    inBand('boss', orders(createMidBossMesh('bajaj')));
    inBand('boss', orders(createCapungMesh()));
    inBand('grenade', orders(createGrenadeMesh()));
    inBand('prisoner', orders(createPrisonerMesh()));
    inBand('pickup', orders(createRewardMesh('grenades')));
    inBand('pickup', orders(createRewardMesh('points')));
    inBand('gate', orders(createEndGateMesh()));
    inBand('terrain', orders(createGroundMesh({ x: 0, y: 0, width: 10, height: 1 }, 'jungle')));
    inBand('terrain', orders(createPlatformMesh({ x: 0, y: 3, width: 4, height: 0.5 }, 'industrial')));

    const shadows = createShadowPool(scene, 2);
    shadows.acquire(1, 1);
    inBand('terrain', scene.children.filter((c) => c instanceof THREE.Mesh && c.visible).map((c) => c.renderOrder));
    shadows.dispose();

    const fx = createFXPool(scene, 8);
    fx.explode(0, 0, 'boss');
    fx.puff(0, 0);
    inBand('fx', scene.children.filter((c) => c instanceof THREE.Mesh).map((c) => c.renderOrder));
    fx.dispose();

    const bullets = createBulletMeshPool(scene, 4);
    const b = bullets.acquire('enemy');
    expect(b).not.toBeNull();
    inBand('bullet', [b!.renderOrder]);
    bullets.dispose();

    // background: sky and far layers stay at 0 (below every band); foreground is the top band
    const bg = createBackground(scene, 20, 1);
    bg.setTheme('jungle');
    const bgOrders = scene.children.flatMap((c) => orders(c));
    const farOrders = bgOrders.filter((o) => o < RENDER_BAND.foreground);
    expect(farOrders.length).toBeGreaterThan(0);
    expect(farOrders.every((o) => o === RENDER_BAND.background)).toBe(true);
    inBand('foreground', bgOrders.filter((o) => o >= RENDER_BAND.foreground));
  });

  test('bullet pool never hands out one mesh twice and returns null when exhausted', () => {
    const scene = new THREE.Scene();
    const pool = createBulletMeshPool(scene, 3);
    const got: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const m = pool.acquire('pistol');
      expect(m).not.toBeNull();
      got.push(m!);
    }
    expect(new Set(got).size).toBe(3);
    expect(pool.acquire('pistol')).toBeNull();

    // released bullets come back to the pool, still in the scene
    pool.release(got[0]);
    expect(pool.acquire('pistol')).toBe(got[0]);
    pool.dispose();
  });
});
