import { test, expect, describe } from 'bun:test';
import type { Pix } from '../pixel/pix.js';
import type { StageTheme } from '../../stages/types.js';
import { terrainFrames, GROUND_W, GROUND_H, PLAT_W, PLAT_H, UNDER_H } from './terrain-frames.js';
import { bakeScenery } from './scenery-layers.js';
import { TILE_W, TILE_H } from './scenery-primitives.js';
import { SNOW_W, SNOW_H } from './scenery-snow.js';

function hash(p: Pix): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < p.data.length; i++) {
    h ^= p.data[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function diff(a: [number, number, number, number], b: [number, number, number, number]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

/** Boundary seam is no worse than the sharpest interior pixel step on the same row/column. */
function worstSeamX(p: Pix): number {
  let worst = -Infinity;
  for (let y = 0; y < p.h; y++) {
    const seam = diff(p.get(0, y), p.get(p.w - 1, y));
    let maxAdj = 0;
    for (let x = 1; x < p.w; x++) maxAdj = Math.max(maxAdj, diff(p.get(x - 1, y), p.get(x, y)));
    worst = Math.max(worst, seam - maxAdj);
  }
  return worst;
}

function worstSeamY(p: Pix): number {
  let worst = -Infinity;
  for (let x = 0; x < p.w; x++) {
    const seam = diff(p.get(x, 0), p.get(x, p.h - 1));
    let maxAdj = 0;
    for (let y = 1; y < p.h; y++) maxAdj = Math.max(maxAdj, diff(p.get(x, y - 1), p.get(x, y)));
    worst = Math.max(worst, seam - maxAdj);
  }
  return worst;
}

function opaquePixels(p: Pix): number {
  let n = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 0) n++;
  return n;
}

function hasPureWhite(p: Pix): boolean {
  for (let i = 0; i < p.data.length; i += 4) {
    if (p.data[i + 3] === 255 && p.data[i] === 255 && p.data[i + 1] === 255 && p.data[i + 2] === 255) return true;
  }
  return false;
}

describe('existing themes are pixel-identical', () => {
  test('jungle terrain and scenery hashes match the pre-stage-3 baseline', () => {
    const tf = terrainFrames('jungle');
    expect({
      ground: hash(tf.ground), groundEdge: hash(tf.groundEdge), platform: hash(tf.platform),
      platformUnder: hash(tf.platformUnder), capL: hash(tf.capL), capR: hash(tf.capR),
    }).toEqual({
      ground: '1657d559', groundEdge: 'e9d7cb43', platform: '9fa92c81',
      platformUnder: '60d1bcd0', capL: '645913e1', capR: '2a0efd89',
    });
    const sc = bakeScenery('jungle');
    expect(hash(sc.sky)).toBe('c74c987a');
    expect(Object.fromEntries(sc.layers.map((l) => [l.id, hash(l.pix)]))).toEqual({
      clouds: '9fb6ce57', far: '1b5c4850', band: '2ceb7cad', haze1: 'db1c8240',
      haze2: 'dc5542aa', mid: '939be09a', near: '4fcf135f', fg: 'da60cc60',
    });
  });

  test('industrial terrain and scenery hashes match the pre-stage-3 baseline', () => {
    const tf = terrainFrames('industrial');
    expect({
      ground: hash(tf.ground), groundEdge: hash(tf.groundEdge), platform: hash(tf.platform),
      platformUnder: hash(tf.platformUnder), capL: hash(tf.capL), capR: hash(tf.capR),
    }).toEqual({
      ground: 'f3bbc95c', groundEdge: 'c58869cd', platform: '2fe47ea5',
      platformUnder: '30ee51c5', capL: '29fa2b79', capR: 'a9c11ae1',
    });
    const sc = bakeScenery('industrial');
    expect(hash(sc.sky)).toBe('c68b3428');
    expect(Object.fromEntries(sc.layers.map((l) => [l.id, hash(l.pix)]))).toEqual({
      clouds: '99c4fedc', far: '899574da', band: '86233575', mid: '0ed537ba',
      near: '56517792', fg: '623486cc',
    });
  });
});

describe('snow theme art', () => {
  const THEMES: StageTheme[] = ['jungle', 'industrial', 'snow'];
  const BASE_LAYERS = ['clouds', 'far', 'band', 'mid', 'near', 'fg'];

  test('every theme has its sky and all base layers at tile size', () => {
    for (const theme of THEMES) {
      const sc = bakeScenery(theme);
      expect(sc.sky.w, theme).toBe(768);
      expect(sc.sky.h, theme).toBe(240);
      expect(opaquePixels(sc.sky), theme).toBeGreaterThan(0);
      const ids = sc.layers.map((l) => l.id);
      for (const id of BASE_LAYERS) expect(ids, `${theme} ${id}`).toContain(id);
      for (const l of sc.layers) {
        expect(l.pix.w, `${theme} ${l.id}`).toBe(TILE_W);
        expect(l.pix.h, `${theme} ${l.id}`).toBe(TILE_H);
        expect(opaquePixels(l.pix), `${theme} ${l.id}`).toBeGreaterThan(0);
      }
    }
  });

  test('snow has both falling-snow layers with drift and fall, one behind the actors and one in front', () => {
    const sc = bakeScenery('snow');
    expect(sc.sky.w).toBe(SNOW_W);
    expect(sc.sky.h).toBe(SNOW_H);
    const back = sc.layers.find((l) => l.id === 'snow-back')!;
    const front = sc.layers.find((l) => l.id === 'snow-front')!;
    expect(back).toBeDefined();
    expect(front).toBeDefined();
    expect(back.z).toBeLessThan(0);
    expect(front.z).toBeGreaterThan(10);
    expect(back.fallPerMs ?? 0).toBeGreaterThan(0);
    expect(front.fallPerMs ?? 0).toBeGreaterThan(0);
    expect(back.driftPerMs ?? 0).toBeGreaterThan(0);
    expect(front.driftPerMs ?? 0).toBeGreaterThan(0);
    // the front layer has fewer, larger flakes: fewer opaque pixels overall but bigger clusters
    expect(opaquePixels(back.pix)).toBeGreaterThan(opaquePixels(front.pix));
    // existing clouds keep their drift setting
    for (const theme of ['jungle', 'industrial'] as const) {
      expect(bakeScenery(theme).layers.find((l) => l.id === 'clouds')!.driftPerMs).toBe(0.0004);
    }
  });

  test('snow terrain frames have the standard sizes and are not blank', () => {
    const tf = terrainFrames('snow');
    expect(tf.ground.w).toBe(GROUND_W);
    expect(tf.ground.h).toBe(GROUND_H);
    expect(tf.platform.w).toBe(PLAT_W);
    expect(tf.platform.h).toBe(PLAT_H);
    expect(tf.platformUnder.h).toBe(UNDER_H);
    for (const [name, p] of Object.entries(tf)) expect(opaquePixels(p), name).toBeGreaterThan(0);
  });

  test('new snow tiles are seamless left/right and the falling-snow tiles wrap vertically', () => {
    const tf = terrainFrames('snow');
    for (const name of ['ground', 'platform', 'platformUnder'] as const) {
      expect(worstSeamX(tf[name]), `terrain ${name}`).toBeLessThanOrEqual(0);
    }
    for (const l of bakeScenery('snow').layers) {
      expect(worstSeamX(l.pix), `layer ${l.id}`).toBeLessThanOrEqual(0);
    }
    for (const id of ['snow-back', 'snow-front'] as const) {
      const l = bakeScenery('snow').layers.find((x) => x.id === id)!;
      expect(worstSeamY(l.pix), `vertical ${id}`).toBeLessThanOrEqual(0);
    }
  });

  test('snow tiles never use pure white, so white flashes stay readable', () => {
    const tf = terrainFrames('snow');
    for (const [name, p] of Object.entries(tf)) expect(hasPureWhite(p), `terrain ${name}`).toBe(false);
    const sc = bakeScenery('snow');
    expect(hasPureWhite(sc.sky)).toBe(false);
    for (const l of sc.layers) expect(hasPureWhite(l.pix), `layer ${l.id}`).toBe(false);
  });
});
