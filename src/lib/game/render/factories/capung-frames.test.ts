import { test, expect, describe } from 'bun:test';
import * as THREE from 'three';
import type { Pix } from '../pixel/pix.js';
import {
  CAPUNG_FW, CAPUNG_FH, CAPUNG_DIE_MS, CAPUNG_BLINK_MS, CAPUNG_CRASH_MS,
  buildCapungFrames, buildCapungCompositeFrames,
} from './capung-frames.js';
import { createCapungMesh } from './capung-mesh.js';

function opaque(f: Pix): number {
  let n = 0;
  for (let i = 3; i < f.data.length; i += 4) if (f.data[i] > 0) n++;
  return n;
}

function bounds(f: Pix) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    if (f.data[(y * f.w + x) * 4 + 3] === 0) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

describe('capung frames', () => {
  test('every frame is 104x56, non-empty and not clipped at an edge', () => {
    const sheet = buildCapungFrames();
    expect(CAPUNG_FW).toBe(104);
    expect(CAPUNG_FH).toBe(56);
    for (const [name, frames] of Object.entries(sheet)) {
      for (const f of frames) {
        expect(f.w, name).toBe(CAPUNG_FW);
        expect(f.h, name).toBe(CAPUNG_FH);
        expect(opaque(f), name).toBeGreaterThan(0);
        const b = bounds(f);
        expect(b.minX, name).toBeGreaterThan(0);
        expect(b.maxX, name).toBeLessThan(CAPUNG_FW - 1);
        expect(b.minY, name).toBeGreaterThan(0);
        expect(b.maxY, name).toBeLessThan(CAPUNG_FH - 1);
      }
    }
  });

  test('fly is a 4-frame rotor loop; each wind-up and attack has its own look', () => {
    const s = buildCapungFrames();
    expect(s.fly).toHaveLength(4);
    expect(s.fly[0].data).not.toEqual(s.fly[1].data);
    for (const name of ['windupAim', 'windupBombs', 'windupRain']) {
      expect(s[name], name).toHaveLength(3);
      expect(s[name][0].data).not.toEqual(s[name + 'D'][0].data);
    }
    expect(s.windupAim[2].data).not.toEqual(s.windupBombs[2].data);
    expect(s.windupBombs[2].data).not.toEqual(s.windupRain[2].data);
    expect(s.windupAim[2].data).not.toEqual(s.windupRain[2].data);
    for (const name of ['attackAim', 'attackBombs', 'attackRain']) expect(s[name], name).toHaveLength(2);
    expect(s.recover).toHaveLength(2);
    expect(s.hit[0].data).not.toEqual(s.fly[0].data);
  });

  test('three damage levels differ: phase 2 smoke and dents, phase 3 fire and cracked eye', () => {
    const s = buildCapungFrames();
    expect(s.fly[0].data).not.toEqual(s.flyD[0].data);
    expect(s.flyD[0].data).not.toEqual(s.flyDD[0].data);
    expect(s.fly[0].data).not.toEqual(s.flyDD[0].data);
    // more damaged pixels / smoke and fire colours show up
    expect(opaque(s.flyDD[0])).toBeGreaterThan(opaque(s.fly[0]));
    // composite has one frame per anim
    const c = buildCapungCompositeFrames();
    for (const [name, frames] of Object.entries(c)) {
      expect(frames, name).toHaveLength(1);
      expect(opaque(frames[0]), name).toBeGreaterThan(0);
    }
  });
});

describe('createCapungMesh', () => {
  const base = {
    vx: 0, vy: 0, grounded: false, facingRight: true, muzzleFlash: 0, phase: 1,
    tMs: 0, stateMs: 0, telegraph: false, hitFlash: 0, w: 5, h: 2,
  };
  const local = () => ({ walkT: 0 } as { walkT: number; [k: string]: number });

  test('exposes body, animate, die, death timing and the ground burst', () => {
    const g = createCapungMesh();
    expect(g.position.z).toBe(15);
    expect(g.userData.dieMs).toBe(CAPUNG_DIE_MS);
    expect(CAPUNG_DIE_MS).toBe(2200);
    expect(g.userData.explodeAtStart).toBe(true);
    expect(g.userData.groundBurstMs).toBe(CAPUNG_CRASH_MS);
    expect(g.userData.parts.body).toBeDefined();
    expect(typeof g.userData.animate).toBe('function');
    expect(typeof g.userData.die).toBe('function');
  });

  test('animate picks fly, each wind-up, attack, recover, hit and the phase damage variants', () => {
    const g = createCapungMesh();
    const body = g.userData.parts.body;
    const run = (extra: Record<string, unknown>) => {
      g.userData.animate(g, g.userData.parts, { ...base, ...extra }, 16, local());
      return body.curAnim;
    };
    expect(run({ tMs: 100 })).toBe('fly');
    expect(run({ telegraph: true, attack: 'aim', stateMs: 10 })).toBe('windupAim');
    expect(run({ telegraph: true, attack: 'bombs', stateMs: 10 })).toBe('windupBombs');
    expect(run({ telegraph: true, attack: 'rain', stateMs: 10 })).toBe('windupRain');
    expect(run({ midState: 'attack', attack: 'aim', stateMs: 10 })).toBe('attackAim');
    expect(run({ midState: 'attack', attack: 'bombs', stateMs: 10 })).toBe('attackBombs');
    expect(run({ midState: 'attack', attack: 'rain', stateMs: 10 })).toBe('attackRain');
    expect(run({ midState: 'recover', stateMs: 10 })).toBe('recover');
    expect(run({ hitFlash: 40 })).toBe('hit');
    expect(run({ phase: 2, tMs: 100 })).toBe('flyD');
    expect(run({ phase: 3, tMs: 100 })).toBe('flyDD');
    expect(run({ phase: 2, telegraph: true, attack: 'aim' })).toBe('windupAimD');
    expect(run({ phase: 3, telegraph: true, attack: 'rain' })).toBe('windupRainDD');
    expect(run({ phase: 3, midState: 'attack', attack: 'bombs' })).toBe('attackBombsDD');
    // a hit flash must NOT hide the wind-up look
    expect(run({ phase: 2, hitFlash: 60, telegraph: true, attack: 'bombs', stateMs: 10 })).toBe('windupBombsD');
  });

  test('animate tilts nose-down when moving and flips facing', () => {
    const g = createCapungMesh();
    g.userData.animate(g, g.userData.parts, { ...base, vx: 4, facingRight: false }, 16, local());
    expect(g.scale.x).toBe(-1);
    expect(g.rotation.z).toBeGreaterThan(0);
    g.userData.animate(g, g.userData.parts, { ...base, vx: 0, facingRight: true }, 16, local());
    expect(g.rotation.z).toBe(0);
  });

  test('die falls from the air to the ground at 1, spins, and blinks out after 2200 ms', () => {
    const g = createCapungMesh();
    g.position.set(10, 7.5, 15);
    const l = local();
    g.userData.die(g, g.userData.parts, 0, l);
    expect(g.position.y).toBeCloseTo(7.5, 2);
    g.userData.die(g, g.userData.parts, 600, l);
    expect(g.rotation.z).not.toBe(0);
    expect(g.visible).toBe(true);
    // the body centre (1.2 above the origin) falls all the way, and the nose never goes into the ground
    let last = Infinity;
    for (let t = 0; t < CAPUNG_CRASH_MS; t += 25) {
      g.userData.die(g, g.userData.parts, t, l);
      const centre = g.position.y + Math.cos(g.rotation.z) * 1.2;
      expect(centre).toBeLessThanOrEqual(last + 1e-9);
      last = centre;
      const nose = centre - Math.abs(Math.sin(g.rotation.z)) * 3.25;
      expect(nose).toBeGreaterThan(1);
    }
    g.userData.die(g, g.userData.parts, CAPUNG_CRASH_MS + 20, l);
    expect(g.position.y).toBeCloseTo(1, 1);
    // blink out near the end, gone at 2200 ms
    let blinkOff = false;
    for (let t = CAPUNG_DIE_MS - CAPUNG_BLINK_MS; t <= CAPUNG_DIE_MS; t += 10) {
      g.userData.die(g, g.userData.parts, t, l);
      if (!g.visible) blinkOff = true;
    }
    expect(blinkOff).toBe(true);
    g.userData.die(g, g.userData.parts, CAPUNG_DIE_MS, l);
    expect(g.visible).toBe(false);
    expect(l.baseX).toBe(10);
  });
});
