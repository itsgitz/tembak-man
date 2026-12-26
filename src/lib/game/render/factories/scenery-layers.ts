// Parallax scenery per stage theme. Pure Pix, no three.
//
// Each layer is one seamless TILE_W x TILE_H tile covering world y -4..14 (288 px).
// Render rule (see background-mesh.ts): screen offset of a layer = k * cameraX, so
// k = 0 is camera-locked (sky), small k is far away, k > 1 is foreground.

import { Pix } from '../pixel/pix.js';
import type { Ramp } from '../pixel/pix.js';
import type { StageTheme } from '../../stages/types.js';
import {
  TILE_W, TILE_H, GROUND_ROW, rowOf, mixColor, paintSky, cumulus, smokeBank, mountains, waterfall, ridgeHeight,
  palm, thatchHut, wreckPlane, bushClump, fern, bigLeaf,
  factoryHall, lattice, crane, chimney, tank, pipeRun, fence, barrel, crate, beacon, girder,
  chain, periodic, type Peak,
} from './scenery-primitives.js';
import {
  denseTree, raggedCanopy, carvedTemple, distantForest, lightShafts, mist,
} from './scenery-jungle.js';
import {
  snowSky, snowClouds, snowFar, snowBand, snowHaze, snowMid, snowNear, snowFg, snowFlakesBack, snowFlakesFront,
} from './scenery-snow.js';

export type LayerId = 'clouds' | 'far' | 'band' | 'haze1' | 'haze2' | 'mid' | 'near' | 'fg' | 'snow-back' | 'snow-front';

export interface SceneryLayer {
  id: LayerId;
  pix: Pix;
  /** three.js z of the plane */
  z: number;
  /** screen offset factor: layer moves k * cameraX on screen */
  k: number;
  /** Constant horizontal drift in world units per ms (e.g. clouds, falling snow). */
  driftPerMs?: number;
  /** Constant downward drift in world units per ms (falling snow). */
  fallPerMs?: number;
}

export interface SceneryTheme {
  /** camera-locked sky, TILE_SKY_W x TILE_SKY_H px, covers the full frustum */
  sky: Pix;
  /** sun/glow colour used for the sky plane's base tint */
  skyBase: number;
  /** clear colour, matches the sky horizon */
  clear: number;
  layers: SceneryLayer[];
}

export const SKY_W = 768;
export const SKY_H = 240;

function gradient(stops: [number, number][], n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k];
    const [t1, c1] = stops[k + 1];
    const u = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
    out.push(mixColor(c0, c1, Math.max(0, Math.min(1, u))));
  }
  return out;
}

function sunDisc(p: Pix, cx: number, cy: number, r: number, ramp: Ramp): void {
  p.ellipse(cx, cy, r, r, ramp);
}

// ---------- JUNGLE ----------

const JUNGLE = {
  cloud: [0x8fb4c4, 0xb4d2d2, 0xdce8dc, 0xf4f2e4, 0xfffbec] as Ramp,
  mount: [0x3e7e88, 0x5c9ea0, 0x7fb8aa, 0xa6cfa0, 0xd0e4a0] as Ramp,
  canopyFar: [0x2c6a5e, 0x3a8064, 0x4f9a64, 0x72b464, 0xa0d070] as Ramp,
  leafMid: [0x1f5a48, 0x2e7a4c, 0x4a9a52, 0x6eb85e, 0x9ed46c] as Ramp,
  wood: [0x2e1e24, 0x4e3026, 0x7a4e30, 0xa26e3e, 0xc89a58] as Ramp,
  stone: [0x5a4a48, 0x7a6658, 0xa08a6a, 0xbca47a, 0xd8c498] as Ramp,
  moss: [0x2a5a34, 0x3a7a3e, 0x52a048, 0x78c058, 0xacd872] as Ramp,
  straw: [0x6a5a2a, 0x96803c, 0xc4a654, 0xe2c470] as Ramp,
  near: [0x2a5a34, 0x3a7a3e, 0x52a048, 0x78c058, 0xacd872] as Ramp,
  fg: [0x0c2418, 0x153a24, 0x1f5030, 0x2c6a3a] as Ramp,
  olive: [0x22263a, 0x3a4632, 0x5e6e3a, 0x8c9a4e, 0xbcc470] as Ramp,
  rust: [0x3a1a28, 0x6a2a24, 0xa04a24, 0xc8742e, 0xe8b050] as Ramp,
  skyStops: [[0, 0x2aa8c0], [0.45, 0x7ed6c4], [0.8, 0xd6eec0], [1, 0xfdeca8]] as [number, number][],
  haze: { clouds: 0, far: 0xb8e0d0, band: 0xb8e4c8, mid: 0xb0dccc } as const,
};

function jungleSky(): Pix {
  const pal = gradient(JUNGLE.skyStops, 16);
  const sx = 280;
  const sy = 60;
  const sky = paintSky(SKY_W, SKY_H, pal, (x, y) => {
    const t = y / (SKY_H - 1);
    const d = Math.hypot(x - sx, (y - sy) * 1.0);
    const glow = 4.5 * Math.exp(-d / 150);
    return t * (pal.length - 1) + glow;
  });
  sunDisc(sky, sx, sy, 22, [0xffe9a0, 0xfff4c0, 0xfffbe6, 0xffffff]);
  return sky;
}

function jungleClouds(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  cumulus(p, 40, rowOf(9.2), 120, 40, JUNGLE.cloud, 11);
  cumulus(p, 190, rowOf(10.8), 90, 30, JUNGLE.cloud, 12);
  cumulus(p, 300, rowOf(9.0), 140, 46, JUNGLE.cloud, 13);
  cumulus(p, 420, rowOf(10.2), 100, 34, JUNGLE.cloud, 14);
  return p;
}

function jungleFar(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = rowOf(-4);
  // back range: broad, pale, hazed hard
  const back = new Pix(TILE_W, TILE_H);
  mountains(back, base, [
    { x: 60, h: 84, w: 170 },
    { x: 250, h: 100, w: 190 },
    { x: 420, h: 70, w: 150 },
  ], JUNGLE.mount, 7);
  back.tint(JUNGLE.haze.far, 0.55);
  p.blit(back, 0, 0);
  // front range: broad and facetted, one waterfall
  const front = new Pix(TILE_W, TILE_H);
  // crests sit above the canopy band (rows ~110..135), so the range shows as a hazy skyline
  const peaks: Peak[] = [
    { x: 10, h: 168, w: 170 },
    { x: 172, h: 186, w: 170 },
    { x: 340, h: 150, w: 170 },
  ];
  mountains(front, base, peaks, JUNGLE.mount, 3);
  // fall runs down the flank of the 172 peak from just under its crest to the canopy
  const fallX = 192;
  const crest = Math.round(base - ridgeHeight(fallX, peaks, 3));
  waterfall(front, fallX, crest + 5, rowOf(4.6), 3, JUNGLE.mount);
  front.tint(JUNGLE.haze.far, 0.3);
  p.blit(front, 0, 0);
  return p;
}

function jungleBand(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const wave = (x: number) => rowOf(4.8) + 8 * periodic(x, 4) + 4 * periodic(x * 2, 9);
  raggedCanopy(p, rowOf(-4), wave, JUNGLE.canopyFar, 21);
  p.tint(JUNGLE.haze.band, 0.24);
  return p;
}

/** Hazy distant trunks and undergrowth, in a light teal tone. Low contrast, y 1..9. */
function jungleHaze1(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  distantForest(p, 401, 9, [0x3e8a8c, 0x52999a, 0x6aaca8, 0x84beb6] as Ramp, rowOf(0.5), [0x247a74, 0x2f8c84, 0x3f9e96, 0x5cb4a8] as Ramp);
  return p;
}

/** Nearer haze plane: lighter trunks, diagonal light shafts, and mist at the ground line. */
function jungleHaze2(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  distantForest(p, 402, 6, [0x3f9294, 0x4fa29e, 0x66b0a6, 0x7ec0b4] as Ramp, rowOf(1.2), null);
  lightShafts(p, 403, 6, 0xfff4c0, rowOf(3));
  mist(p, rowOf(2.6), rowOf(0.6), 0xd8f2e0, 110, 404);
  return p;
}

function jungleMid(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW;
  // crowns: 0.8 to 1.3 of tile height, one leaves the top of the screen
  denseTree(p, 40, base, rowOf(8.2), 96, 46, 3, JUNGLE.leafMid, JUNGLE.wood, 31);
  denseTree(p, 150, base, rowOf(9.4), 84, 40, -4, JUNGLE.leafMid, JUNGLE.wood, 32);
  denseTree(p, 262, base, rowOf(8.8), 70, 38, 4, JUNGLE.leafMid, JUNGLE.wood, 33);
  denseTree(p, 382, base, rowOf(12.2), 104, 50, -3, JUNGLE.leafMid, JUNGLE.wood, 34);
  palm(p, 82, base, 118, 14, JUNGLE.leafMid, JUNGLE.wood, 41);
  palm(p, 330, base, 110, -12, JUNGLE.leafMid, JUNGLE.wood, 42);
  carvedTemple(p, 222, base, 78, 56, JUNGLE.stone, JUNGLE.moss, 51);
  thatchHut(p, 414, base, 30, 26, JUNGLE.straw, JUNGLE.wood);
  wreckPlane(p, 120, base, JUNGLE.olive, JUNGLE.rust);
  p.tint(JUNGLE.haze.mid, 0.1);
  return p;
}

function jungleNear(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW + 2;
  const xs = [4, 46, 92, 148, 196, 258, 300, 352, 402, 430];
  xs.forEach((x, i) => {
    bushClump(p, x, base, 9 + (i % 3) * 2, 5 + (i % 2) * 2, JUNGLE.near, 60 + i);
  });
  for (let i = 0; i < 9; i++) {
    fern(p, 22 + i * 50, base, 11 + (i % 3) * 2, JUNGLE.near, 80 + i);
  }
  return p;
}

function jungleFg(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const bottom = TILE_H + 12;
  bigLeaf(p, 30, bottom, 70, 232, 9, JUNGLE.fg, JUNGLE.fg[3]);
  bigLeaf(p, 130, bottom, 96, 240, 8, JUNGLE.fg, JUNGLE.fg[3]);
  bigLeaf(p, 290, bottom, 336, 228, 10, JUNGLE.fg, JUNGLE.fg[3]);
  bigLeaf(p, 400, bottom, 438, 238, 8, JUNGLE.fg, JUNGLE.fg[3]);
  return p;
}

// ---------- INDUSTRIAL ----------

const INDUSTRIAL = {
  smoke: [0x3a2c3e, 0x5a4454, 0x7e5e62, 0xa67e6a, 0xd0a07a] as Ramp,
  far: [0x2a1e38, 0x3c2c4a, 0x54405a, 0x766070] as Ramp,
  hall: [0x2e2436, 0x4a3a48, 0x6e5a62, 0x9a7a6c, 0xc89a70] as Ramp,
  hallFar: [0x2a2236, 0x3a2e46, 0x52445a, 0x6e5c6a] as Ramp,
  steel: [0x2a2c44, 0x4a5068, 0x7c8498, 0xb4bccb, 0xe6ecf2] as Ramp,
  gunmetal: [0x1c1e34, 0x30344e, 0x4c5470, 0x7a8294, 0xb0b8c4] as Ramp,
  brick: [0x3a2028, 0x5e3030, 0x824036, 0x9a5a40] as Ramp,
  barrelBody: [0x2a2430, 0x4a3e4a, 0x6e5e5e, 0x92767a, 0xb8988a] as Ramp,
  crate: [0x3a2a24, 0x5e4230, 0x84603a, 0xa87e4e, 0xc8a064] as Ramp,
  fg: [0x14141e, 0x22222e, 0x30303e, 0x44444e] as Ramp,
  skyStops: [[0, 0x1a1034], [0.35, 0x4a1c4e], [0.62, 0xa43c44], [0.82, 0xe2703a], [0.94, 0xffb450], [1, 0xffe49a]] as [number, number][],
  haze: { far: 0x7a4a6a, band: 0x8a5a6e, mid: 0x6e4a5e } as const,
};

function industrialSky(): Pix {
  const pal = gradient(INDUSTRIAL.skyStops, 16);
  const sx = 384;
  const sy = 150;
  const sky = paintSky(SKY_W, SKY_H, pal, (x, y) => {
    const t = y / (SKY_H - 1);
    const d = Math.hypot(x - sx, (y - sy) * 1.2);
    const glow = 3.4 * Math.exp(-d / 210);
    return t * (pal.length - 1) + glow;
  });
  sunDisc(sky, sx, sy, 40, [0xffd070, 0xffe49a, 0xfff0c0, 0xfffbe6]);
  return sky;
}

function industrialClouds(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  // wide, flat-bottomed smoke banks
  smokeBank(p, 70, rowOf(8.4), 170, 34, INDUSTRIAL.smoke, 71);
  smokeBank(p, 300, rowOf(9.0), 190, 40, INDUSTRIAL.smoke, 73);
  smokeBank(p, 430, rowOf(8.0), 110, 22, INDUSTRIAL.smoke, 74);
  return p;
}

function industrialFar(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW;
  lattice(p, 40, base, 26, 150, INDUSTRIAL.steel);
  lattice(p, 262, base, 30, 172, INDUSTRIAL.steel);
  crane(p, 124, base, 150, 62, INDUSTRIAL.steel);
  chimney(p, 200, base, 14, 120, INDUSTRIAL.brick);
  chimney(p, 392, base, 12, 100, INDUSTRIAL.brick);
  cumulus(p, 204, rowOf(4) - 4, 70, 28, INDUSTRIAL.smoke, 81);
  cumulus(p, 396, rowOf(4) + 4, 56, 22, INDUSTRIAL.smoke, 82);
  p.tint(INDUSTRIAL.haze.far, 0.42);
  return p;
}

function industrialBand(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW;
  factoryHall(p, 96, base, 82, 34, INDUSTRIAL.hallFar, 0xff9a40, 91);
  factoryHall(p, 340, base, 76, 30, INDUSTRIAL.hallFar, 0xff9a40, 92);
  p.tint(INDUSTRIAL.haze.band, 0.26);
  return p;
}

function industrialMid(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW;
  factoryHall(p, 36, base, 120, 62, INDUSTRIAL.hall, 0xffc050, 101);
  factoryHall(p, 232, base, 140, 74, INDUSTRIAL.hall, 0xffc050, 102);
  factoryHall(p, 384, base, 90, 54, INDUSTRIAL.hall, 0xffc050, 103);
  tank(p, 180, base, 15, 46, INDUSTRIAL.steel, 111);
  tank(p, 330, base, 12, 34, INDUSTRIAL.steel, 112);
  // dim, short pipe run: a quiet sky line, not a glowing bar
  pipeRun(p, 0, TILE_W, rowOf(6.2), 3, INDUSTRIAL.gunmetal);
  beacon(p, 80, rowOf(10.2), 0xff4a3a);
  beacon(p, 300, rowOf(9.4), 0xff4a3a);
  p.tint(INDUSTRIAL.haze.mid, 0.12);
  return p;
}

function industrialNear(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW + 2;
  fence(p, 0, TILE_W, base, 18, INDUSTRIAL.steel);
  barrel(p, 150, base, 5, 14, INDUSTRIAL.barrelBody, 0x1a1420);
  barrel(p, 166, base, 5, 14, INDUSTRIAL.barrelBody, 0x1a1420);
  barrel(p, 176, base, 4, 11, INDUSTRIAL.barrelBody, 0x1a1420);
  barrel(p, 392, base, 5, 14, INDUSTRIAL.barrelBody, 0x1a1420);
  crate(p, 300, base, 16, INDUSTRIAL.crate, 0x2a1a14);
  crate(p, 318, base, 12, INDUSTRIAL.crate, 0x2a1a14);
  crate(p, 110, base, 14, INDUSTRIAL.crate, 0x2a1a14);
  return p;
}

function industrialFg(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  // one girder crosses the tile seam (300..448 + 0..120) so the repeat stays continuous.
  // Dark gunmetal: these are silhouettes in front of the actors, not highlights.
  const dark = INDUSTRIAL.gunmetal;
  girder(p, 300, TILE_W, rowOf(0.6), dark);
  girder(p, 0, 120, rowOf(0.6), dark);
  girder(p, 330, 390, rowOf(0.2), dark);
  chain(p, 150, rowOf(0.8), 8, dark);
  chain(p, 156, rowOf(0.8), 8, dark);
  chain(p, 276, rowOf(0.8), 8, dark);
  return p;
}

// ---------- assembly ----------

const cache = new Map<StageTheme, SceneryTheme>();

/** One builder per theme: a theme without one is a type error. */
const SCENERY_BUILDERS: Record<StageTheme, () => SceneryTheme> = {
  jungle: () => ({
    sky: jungleSky(),
    skyBase: 0x2aa8c0,
    clear: 0x9ad8c8,
    layers: [
      { id: 'clouds', pix: jungleClouds(), z: -15, k: 0.08, driftPerMs: 0.0004 },
      { id: 'far', pix: jungleFar(), z: -10, k: 0.15 },
      { id: 'band', pix: jungleBand(), z: -6, k: 0.3 },
      { id: 'haze1', pix: jungleHaze1(), z: -5, k: 0.27 },
      { id: 'haze2', pix: jungleHaze2(), z: -4, k: 0.4 },
      { id: 'mid', pix: jungleMid(), z: -2, k: 0.55 },
      { id: 'near', pix: jungleNear(), z: -1, k: 0.85 },
      { id: 'fg', pix: jungleFg(), z: 18, k: 1.3 },
    ],
  }),
  industrial: () => ({
    sky: industrialSky(),
    skyBase: 0x1a1034,
    clear: 0x6e2a50,
    layers: [
      { id: 'clouds', pix: industrialClouds(), z: -15, k: 0.08, driftPerMs: 0.0004 },
      { id: 'far', pix: industrialFar(), z: -10, k: 0.15 },
      { id: 'band', pix: industrialBand(), z: -6, k: 0.3 },
      { id: 'mid', pix: industrialMid(), z: -2, k: 0.55 },
      { id: 'near', pix: industrialNear(), z: -1, k: 0.85 },
      { id: 'fg', pix: industrialFg(), z: 18, k: 1.3 },
    ],
  }),
  snow: () => ({
    sky: snowSky(),
    skyBase: 0x080e2a,
    clear: 0x263a66,
    layers: [
      { id: 'clouds', pix: snowClouds(), z: -15, k: 0.08, driftPerMs: 0.0004 },
      { id: 'far', pix: snowFar(), z: -10, k: 0.15 },
      { id: 'band', pix: snowBand(), z: -6, k: 0.3 },
      { id: 'mid', pix: snowMid(), z: -2, k: 0.55 },
      { id: 'haze1', pix: snowHaze(), z: -1.5, k: 0.45 },
      { id: 'near', pix: snowNear(), z: -1, k: 0.85 },
      {
        id: 'snow-back', pix: snowFlakesBack(), z: -0.5, k: 0.75,
        driftPerMs: 0.00012, fallPerMs: 0.0011,
      },
      {
        id: 'snow-front', pix: snowFlakesFront(), z: 17, k: 1.15,
        driftPerMs: 0.00022, fallPerMs: 0.0018,
      },
      { id: 'fg', pix: snowFg(), z: 18, k: 1.3 },
    ],
  }),
};

/** Bake the full scenery set for a theme. Results are cached per theme. */
export function bakeScenery(theme: StageTheme): SceneryTheme {
  const hit = cache.get(theme);
  if (hit) return hit;
  const out = SCENERY_BUILDERS[theme]();
  cache.set(theme, out);
  return out;
}

export function clearSceneryCache(): void {
  cache.clear();
}
