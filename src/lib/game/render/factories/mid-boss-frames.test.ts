import { test, expect, describe } from 'bun:test';
import * as THREE from 'three';
import type { Pix } from '../pixel/pix.js';
import { MID_BOSS_FW, MID_BOSS_FH, MID_BOSS_DIE_MS, buildMidBossFrames, buildMidBossCompositeFrames } from './mid-boss-frames.js';
import { createMidBossMesh } from './mid-boss-mesh.js';
import type { MidBossKind } from '../../mid-bosses.js';

function opaque(p: Pix): number {
  let n = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 0) n++;
  return n;
}

function bounds(p: Pix) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (p.data[(y * p.w + x) * 4 + 3] === 0) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

const KINDS: MidBossKind[] = ['celeng', 'bajaj'];

describe('mid-boss frames', () => {
  for (const kind of KINDS) {
    test(`${kind}: every frame is 55x45, non-empty, with no top or side clipping`, () => {
      const sheet = buildMidBossFrames(kind);
      const required = ['move', 'windupCharge', 'charge', 'fire', 'recover', 'hit'];
      if (kind === 'celeng') required.push('windupMortar');
      else required.push('windupBurst');
      for (const anim of required) {
        expect(sheet[anim], `${kind} ${anim}`).toBeDefined();
        expect(sheet[anim].length, `${kind} ${anim}`).toBeGreaterThan(0);
        expect(sheet[anim + 'D'], `${kind} ${anim}D`).toBeDefined();
      }
      expect(sheet.move.length).toBeGreaterThanOrEqual(4);
      expect(sheet.windupCharge.length).toBeGreaterThanOrEqual(2);
      expect(sheet.recover.length).toBeGreaterThanOrEqual(2);
      for (const [name, frames] of Object.entries(sheet)) {
        for (const f of frames) {
          expect(f.w, name).toBe(MID_BOSS_FW);
          expect(f.h, name).toBe(MID_BOSS_FH);
          expect(opaque(f), name).toBeGreaterThan(0);
          const b = bounds(f);
          expect(b.minX, name).toBeGreaterThan(0);
          expect(b.maxX, name).toBeLessThan(MID_BOSS_FW - 1);
          expect(b.minY, name).toBeGreaterThan(0);
          expect(b.maxY, name).toBeLessThanOrEqual(MID_BOSS_FH - 1);
        }
      }
    });

    test(`${kind}: damaged frames differ from the normal frames and from each other`, () => {
      const sheet = buildMidBossFrames(kind);
      expect(sheet.moveD[0].data).not.toEqual(sheet.move[0].data);
      expect(sheet.windupChargeD[0].data).not.toEqual(sheet.windupCharge[0].data);
      expect(sheet.hit[0].data).not.toEqual(sheet.move[0].data);
      expect(sheet.dW[0].data).not.toEqual(sheet.dD[0].data);
      expect(sheet.move[0].data).not.toEqual(sheet.move[1].data);
    });

    test(`${kind}: composite frames exist for the contact sheet`, () => {
      const c = buildMidBossCompositeFrames(kind);
      expect(Object.keys(c).length).toBeGreaterThan(0);
      for (const [name, frames] of Object.entries(c)) {
        expect(frames.length, name).toBe(1);
        expect(opaque(frames[0]), name).toBeGreaterThan(0);
      }
    });
  }

  test('the two kinds are different art', () => {
    expect(buildMidBossFrames('celeng').move[0].data).not.toEqual(buildMidBossFrames('bajaj').move[0].data);
    const celeng = buildMidBossCompositeFrames('celeng');
    const bajaj = buildMidBossCompositeFrames('bajaj');
    expect(Object.keys(celeng)).not.toEqual(Object.keys(bajaj));
  });
});

describe('createMidBossMesh', () => {
  for (const kind of KINDS) {
    test(`${kind}: exposes body, animate, die and death timing`, () => {
      const g = createMidBossMesh(kind);
      expect(g.position.z).toBe(15);
      expect(g.userData.dieMs).toBe(MID_BOSS_DIE_MS);
      expect(g.userData.explodeAtStart).toBe(true);
      expect(g.userData.parts.body).toBeDefined();
      expect(typeof g.userData.animate).toBe('function');
      expect(typeof g.userData.die).toBe('function');
    });
  }

  test('animate picks the wind-up, attack, recovery, damaged and hit frames', () => {
    const g = createMidBossMesh('celeng');
    const body = g.userData.parts.body;
    const base = {
      vx: 0, vy: 0, grounded: true, facingRight: false, muzzleFlash: 0, phase: 1,
      tMs: 500, stateMs: 200, telegraph: false, w: 2.6, h: 2, hitFlash: 0,
    };
    const local = { walkT: 0 };
    const run = (extra: Record<string, unknown>) => {
      g.userData.animate(g, g.userData.parts, { ...base, ...extra }, 16, local);
      return body.curAnim;
    };
    expect(run({ telegraph: true, attack: 'mortar' })).toBe('windupMortar');
    expect(run({ telegraph: true, attack: 'charge' })).toBe('windupCharge');
    expect(run({ midState: 'attack', attack: 'charge', vx: 10 })).toBe('charge');
    expect(run({ midState: 'attack', attack: 'mortar' })).toBe('fire');
    expect(run({ midState: 'recover' })).toBe('recover');
    expect(run({ vx: 3 })).toBe('move');
    expect(run({ midState: 'recover', phase: 2 })).toBe('recoverD');
    expect(run({ hitFlash: 40 })).toBe('hit');
    expect(run({ hitFlash: 40, phase: 2 })).toBe('hitD');
    expect(g.scale.x).toBe(-1);
  });

  test('bajaj animate uses windupBurst', () => {
    const g = createMidBossMesh('bajaj');
    const body = g.userData.parts.body;
    g.userData.animate(g, g.userData.parts, {
      vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: 0, phase: 1,
      tMs: 500, stateMs: 200, telegraph: true, attack: 'burst', w: 2.6, h: 2, hitFlash: 0,
    }, 16, { walkT: 0 });
    expect(body.curAnim).toBe('windupBurst');
  });

  test('attack frames follow the attack clock, not the global clock', () => {
    const g = createMidBossMesh('bajaj');
    const body = g.userData.parts.body;
    const frames: number[] = [];
    const real = body.setFrame.bind(body);
    body.setFrame = (a: string, i: number) => { frames.push(i); real(a, i); };
    for (const tMs of [0, 5555]) {
      g.userData.animate(g, g.userData.parts, {
        vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: 0, phase: 1,
        tMs, stateMs: 90, midState: 'attack', attack: 'burst', w: 2.6, h: 2, hitFlash: 0,
      }, 16, { walkT: 0 });
    }
    expect(frames).toEqual([1, 1]);
  });

  test('die sways and sinks the mesh, then hides it', () => {
    const g = createMidBossMesh('bajaj');
    const local: { walkT: number; [k: string]: number } = { walkT: 0 };
    const body = g.userData.parts.body;
    g.position.set(10, 1, 15);
    g.userData.die(g, g.userData.parts, 100, local);
    expect(g.position.x).not.toBe(10); // it shakes
    expect(body.curAnim).toBe('hitD');
    g.userData.die(g, g.userData.parts, 600, local);
    expect(g.position.y).toBeLessThan(1);
    expect(body.curAnim).toBe('dD');
    g.userData.die(g, g.userData.parts, MID_BOSS_DIE_MS, local);
    expect(g.visible).toBe(false);
    expect(local.baseX).toBe(10);
  });
});
