import { test, expect, describe } from 'bun:test';
import * as THREE from 'three';
import { buildPrisonerFrames, PRISONER_FRAME_W, PRISONER_FRAME_H, PRISONER_TIED_FRAMES, PRISONER_FREED_FRAMES, PRISONER_RUN_FRAMES } from './prisoner-frames.js';
import { buildRewardFrames, REWARD_W, REWARD_H, REWARD_GLINT_FRAMES } from './reward-frames.js';
import { createPrisonerMesh } from './prisoner-mesh.js';
import { createRewardMesh } from './reward-mesh.js';
import { RENDER_BAND, bandOrder } from './render-bands.js';
import { createSoldierMesh } from './enemy-meshes.js';
import { buildSoldierFrames } from './soldier-frames.js';

function colours(data: Uint8ClampedArray): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    out.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  }
  return out;
}

const INK = 0x120c14;
const rgb = (v: number): [number, number, number] => [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
/** Light khaki of the enemy helmet and uniform (soldier-frames.ts). The prisoner must not wear it. */
const KHAKI_LIGHT = [0xc8ad6a, 0xf0dc98];

describe('prisoner frames', () => {
  test('tied 4 frames, freed 3 frames, run 6 frames; every frame is the same size, about 24 x 36 px', () => {
    const frames = buildPrisonerFrames();
    expect(frames.tied.length).toBe(4);
    expect(frames.freed.length).toBe(3);
    expect(frames.run.length).toBe(6);
    expect([PRISONER_TIED_FRAMES, PRISONER_FREED_FRAMES, PRISONER_RUN_FRAMES]).toEqual([4, 3, 6]);
    for (const list of Object.values(frames)) {
      for (const f of list) {
        expect(f.w).toBe(PRISONER_FRAME_W);
        expect(f.h).toBe(PRISONER_FRAME_H);
      }
    }
    expect([PRISONER_FRAME_W, PRISONER_FRAME_H]).toEqual([24, 36]);
  });

  test('the tied frames move (struggle, look around): no two are identical', () => {
    const keys = new Set(buildPrisonerFrames().tied.map((f) => Array.from(f.data).join(',')));
    expect(keys.size).toBe(4);
  });

  test('the running frames change from one to the next', () => {
    const run = buildPrisonerFrames().run;
    const keys = new Set(run.map((f) => Array.from(f.data).join(',')));
    expect(keys.size).toBe(6);
  });

  test('a frame has the dark outline, a green apron, a white shirt and an orange headband, and no khaki helmet', () => {
    const isGreen = (v: number) => { const [r, g, b] = rgb(v); return g > r + 0x20 && g > b + 0x20 && g > 0x60; };
    const isWhite = (v: number) => { const [r, g, b] = rgb(v); return r > 0xd0 && g > 0xd0 && b > 0xd0; };
    const isOrange = (v: number) => { const [r, g, b] = rgb(v); return r > 0xc0 && g > 0x60 && g < 0xb0 && b < 0x60; };
    for (const f of buildPrisonerFrames().tied) {
      const c = [...colours(f.data)];
      expect(c).toContain(INK);
      expect(c.some(isGreen)).toBe(true);
      expect(c.some(isWhite)).toBe(true);
      expect(c.some(isOrange)).toBe(true);
      for (const k of KHAKI_LIGHT) expect(c).not.toContain(k);
    }
  });

  test('the prisoner is a different figure from the soldier at a glance: no shared light khaki', () => {
    const soldier = new Set<number>();
    for (const list of Object.values(buildSoldierFrames())) for (const f of list) for (const c of colours(f.data)) soldier.add(c);
    const prisoner = new Set<number>();
    for (const f of buildPrisonerFrames().tied) for (const c of colours(f.data)) prisoner.add(c);
    const shared = [...prisoner].filter((c) => soldier.has(c));
    // a few neutral shades (outline, skin) may match; the helmet khaki must not
    for (const k of KHAKI_LIGHT) expect(prisoner.has(k)).toBe(false);
    expect(shared.length).toBeLessThan(12);
  });
});

describe('reward frames', () => {
  test('grenades and points: 4 glint frames each, about 20 x 18 px', () => {
    for (const kind of ['grenades', 'points'] as const) {
      const frames = buildRewardFrames(kind).idle;
      expect(frames.length).toBe(REWARD_GLINT_FRAMES);
      expect(REWARD_GLINT_FRAMES).toBe(4);
      for (const f of frames) {
        expect(f.w).toBe(REWARD_W);
        expect(f.h).toBe(REWARD_H);
      }
      expect([REWARD_W, REWARD_H]).toEqual([20, 18]);
      const keys = new Set(frames.map((f) => Array.from(f.data).join(',')));
      expect(keys.size).toBe(4);
    }
  });

  test('the grenade bundle has olive paint and an orange strap; the points item has gold', () => {
    const grenade = colours(buildRewardFrames('grenades').idle[0].data);
    expect(grenade.has(INK)).toBe(true);
    expect([...grenade].some((v) => { const [r, g, b] = rgb(v); return g > 0x80 && r < 0xb0 && b < 0x60; })).toBe(true);
    const gold = colours(buildRewardFrames('points').idle[0].data);
    expect([...gold].some((v) => { const [r, g, b] = rgb(v); return r > 0xd0 && g > 0xa0 && b < 0x80; })).toBe(true);
  });
});

describe('prisoner and reward meshes', () => {
  test('the prisoner mesh has an animate hook and a sprite in the prisoner band', () => {
    const mesh = createPrisonerMesh();
    expect(mesh.userData.animate).toBeDefined();
    const sprite = mesh.userData.parts.body as THREE.Mesh;
    expect(sprite.renderOrder).toBeGreaterThanOrEqual(RENDER_BAND.prisoner);
    expect(sprite.renderOrder).toBeLessThan(RENDER_BAND.prisoner + 10);
    expect(bandOrder(RENDER_BAND.prisoner, 0)).toBe(RENDER_BAND.prisoner);
  });

  test('the prisoner animates through tied, freed and running without throwing, and runs facing left', () => {
    const mesh = createPrisonerMesh();
    const { animate, parts } = mesh.userData;
    const local = { walkT: 0 };
    const base = { vx: 0, vy: 0, grounded: true, facingRight: true, muzzleFlash: 0, tMs: 0, w: 1, h: 2 };
    for (let t = 0; t < 1000; t += 16) {
      animate(mesh, parts, { ...base, tMs: t, prisonerState: 'tied', stateMs: t }, 16, local);
    }
    for (let t = 0; t < 800; t += 16) {
      animate(mesh, parts, { ...base, tMs: t, prisonerState: 'freed', stateMs: t }, 16, local);
    }
    for (let t = 0; t < 800; t += 16) {
      animate(mesh, parts, { ...base, vx: -9, facingRight: false, tMs: t, prisonerState: 'running', stateMs: t }, 16, local);
    }
    expect(Number.isFinite(local.walkT)).toBe(true);
    // it ran left last, so the mesh is mirrored
    expect(mesh.scale.x).toBe(-1);
  });

  test('the reward meshes are pickups in the pickup band', () => {
    for (const kind of ['grenades', 'points'] as const) {
      const mesh = createRewardMesh(kind);
      expect(mesh.userData.animate).toBeDefined();
      const sprite = mesh.userData.parts.sprite as THREE.Mesh;
      expect(sprite.renderOrder).toBeGreaterThanOrEqual(RENDER_BAND.pickup);
      expect(sprite.renderOrder).toBeLessThan(RENDER_BAND.pickup + 10);
    }
  });

  test('the soldier mesh still exists beside it (both prisoners and enemies render)', () => {
    expect(createSoldierMesh().userData.animate).toBeDefined();
  });
});
