// Terrain tiles per theme. Pure Pix, no three.
//
// Ground tile: 128 x 84 px = 8 x 5.25 units. Rows 0..3 are the grass/lip zone that rises
// above the walkable top (y = 1). Rows 4.. are the body that runs down past the screen.
// Platform body: 96 x 16 px = 6 x 1 unit (the walkable slab). Caps 8 x 16. Underside 96 x 12.
// All tiles repeat seamlessly along x.

import { Pix, rng } from '../pixel/pix.js';
import type { Ramp } from '../pixel/pix.js';
import type { StageTheme } from '../../stages/types.js';
import { mixColor, periodic } from './scenery-primitives.js';

export const GROUND_W = 128;
export const GROUND_H = 84;
export const GROUND_LIP_ROWS = 4;
export const EDGE_W = 8;
export const PLAT_W = 96;
export const PLAT_H = 16;
export const UNDER_H = 12;
export const CAP_W = 8;

export interface TerrainFrames {
  ground: Pix;
  groundEdge: Pix;
  platform: Pix;
  platformUnder: Pix;
  capL: Pix;
  capR: Pix;
}

/** Draws fn at x and at x +/- period so anything near a tile edge wraps. */
function wrapPer(x: number, halfW: number, period: number, fn: (cx: number) => void): void {
  for (const d of [-period, 0, period]) {
    const cx = x + d;
    if (cx + halfW >= -1 && cx - halfW <= period + 1) fn(cx);
  }
}

const JUNGLE = {
  grassTop: [0x1a3030, 0x2a4e2e, 0x4a7a34, 0x76a440, 0xb0d058] as Ramp,
  dirt: [0x2a1c2a, 0x4a3224, 0x6e4e2a, 0x96703a, 0xbc9450] as Ramp,
  rock: [0x262438, 0x3e3c52, 0x5e5a6e, 0x8a8478, 0xb8b09a] as Ramp,
  root: [0x2e1a24, 0x4e2e22, 0x7a4a2a, 0xa86e3a] as Ramp,
  bone: [0x4a4058, 0x7a7068, 0xa89e8a, 0xd2ccb4, 0xf4f0e0] as Ramp,
  logBark: [0x2e1a24, 0x4e2e22, 0x7a4a2a, 0xa86e3a, 0xc89a58] as Ramp,
  moss: [0x1a3a26, 0x2a5a34, 0x3a7a3e, 0x62a04a, 0x9ccc62] as Ramp,
  vine: [0x163028, 0x244e34, 0x3a7a3e, 0x62a04a, 0x9ccc62] as Ramp,
  shadow: 0x1a1020,
};

const INDUSTRIAL = {
  hazardA: 0xf0c040,
  hazardB: 0x1a1a22,
  steel: [0x2a2c44, 0x4a5068, 0x7c8498, 0xb4bccb, 0xe6ecf2] as Ramp,
  gunmetal: [0x1c1e34, 0x30344e, 0x4c5470, 0x7a8294, 0xb0b8c4] as Ramp,
  rust: [0x3a1a28, 0x6a2a24, 0xa04a24, 0xc8742e, 0xe8b050] as Ramp,
  hole: 0x14141e,
  shadow: 0x0e0c16,
};

// Snow theme: blue-white snow (never pure white, so actors stay readable), frozen earth,
// blue ice and cold timber. Light from the upper left.
const SNOW = {
  snow: [0x567494, 0x7898bc, 0x9cbade, 0xc4dcf2, 0xe4f2ff] as Ramp,
  ice: [0x1e3650, 0x2e5272, 0x447a9e, 0x66a2c6, 0x98cce6] as Ramp,
  earth: [0x142030, 0x203044, 0x2e4258, 0x405872, 0x587490] as Ramp,
  rock: [0x222a3a, 0x344156, 0x485a72, 0x667a92, 0x8a9eb4] as Ramp,
  timber: [0x1e1a28, 0x322834, 0x4c3b42, 0x6c5650, 0x8e7664] as Ramp,
  icicle: [0x3a5c7c, 0x5e88aa, 0x8ab4d2, 0xb8d8ec, 0xd8ecfa] as Ramp,
  shadow: 0x0c1624,
};

function darken(p: Pix, fromRow: number, toRow: number, color: number, maxAmt: number): void {
  p.mapColors((c, _x, y) => {
    if (y < fromRow) return c;
    const t = Math.min(1, (y - fromRow) / Math.max(1, toRow - fromRow)) * maxAmt;
    return mixColor(c, color, t);
  });
}

// ---------- ground ----------

function jungleGround(): Pix {
  const p = new Pix(GROUND_W, GROUND_H);
  const r = rng(301);
  // soil body with layered strata
  for (let y = GROUND_LIP_ROWS; y < GROUND_H; y++) {
    for (let x = 0; x < GROUND_W; x++) {
      const layer = Math.floor((y - GROUND_LIP_ROWS) / 14);
      const idx = Math.max(0, 3 - layer - (r() < 0.12 ? 1 : 0));
      p.px(x, y, JUNGLE.dirt[Math.min(4, Math.max(0, idx))]);
    }
  }
  // grass lip: 2..3 px of lit grass with a ragged lower edge
  for (let x = 0; x < GROUND_W; x++) {
    const bottom = GROUND_LIP_ROWS + 2 + Math.floor(r() * 2);
    for (let y = GROUND_LIP_ROWS; y < bottom + 1; y++) {
      p.px(x, y, y === GROUND_LIP_ROWS ? JUNGLE.grassTop[4] : JUNGLE.grassTop[3]);
    }
    if (r() < 0.22) p.px(x, bottom + 1, JUNGLE.grassTop[2]);
    if (r() < 0.12) p.px(x, bottom + 2, JUNGLE.grassTop[2]);
  }
  // grass tufts overhanging the lip, rising into the transparent zone above
  for (let x = 2; x < GROUND_W; x += 5 + Math.floor(r() * 7)) {
    const h = 2 + Math.floor(r() * 3);
    const lean = Math.floor(r() * 3) - 1;
    const c = r() < 0.5 ? JUNGLE.grassTop[4] : JUNGLE.grassTop[3];
    p.line(x, GROUND_LIP_ROWS, x + lean * 2, GROUND_LIP_ROWS - h, c);
    p.px(x + 1, GROUND_LIP_ROWS - 1, JUNGLE.grassTop[2]);
    if (r() < 0.5) p.px(x - 1, GROUND_LIP_ROWS, JUNGLE.grassTop[2]);
  }
  // roots dropping from the lip
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(r() * GROUND_W);
    const len = 6 + Math.floor(r() * 14);
    for (let k = 0; k < len; k++) {
      wrapPer(x + Math.round(Math.sin(k * 0.6 + i) * 0.8), 1, GROUND_W, (cx) => {
        p.px(cx, GROUND_LIP_ROWS + 3 + k, JUNGLE.root[1 + (k > len / 2 ? 1 : 0)]);
      });
    }
  }
  // embedded stones
  for (let i = 0; i < 16; i++) {
    const x = r() * GROUND_W;
    const y = 16 + r() * 52;
    const rx = 1.5 + r() * 2.5;
    const ry = 1.2 + r() * 1.6;
    wrapPer(x, rx + 1, GROUND_W, (cx) => p.ellipse(cx, y, rx, ry, JUNGLE.rock));
  }
  // bones
  for (let i = 0; i < 3; i++) {
    const x = Math.floor(r() * (GROUND_W - 10)) + 2;
    const y = 30 + Math.floor(r() * 30);
    p.line(x, y, x + 6, y - 1, JUNGLE.bone[3]);
    p.px(x - 1, y - 1, JUNGLE.bone[4]);
    p.px(x + 7, y - 1, JUNGLE.bone[4]);
    p.px(x + 7, y, JUNGLE.bone[2]);
  }
  // pebbles and speckle
  p.noise(7, 0.08, JUNGLE.dirt);
  darken(p, 30, GROUND_H, JUNGLE.shadow, 0.55);
  return p;
}

function industrialGround(): Pix {
  const p = new Pix(GROUND_W, GROUND_H);
  const r = rng(311);
  const S = INDUSTRIAL.steel;
  // hazard lip rows 4..7
  for (let y = GROUND_LIP_ROWS; y < GROUND_LIP_ROWS + 4; y++) {
    for (let x = 0; x < GROUND_W; x++) {
      const band = ((x + (y - GROUND_LIP_ROWS) * 2) >> 2) & 1;
      p.px(x, y, band ? INDUSTRIAL.hazardA : INDUSTRIAL.hazardB);
    }
  }
  p.rect(0, GROUND_LIP_ROWS + 4, GROUND_W, 1, S[0]);
  // deck plate rows 9..43: dusk-dark steel, panel seams, bolt heads
  const deck = INDUSTRIAL.gunmetal;
  for (let y = 9; y < 44; y++) {
    for (let x = 0; x < GROUND_W; x++) {
      p.px(x, y, deck[2]);
    }
  }
  for (let x = 0; x < GROUND_W; x += 32) p.rect(x, 9, 1, 35, deck[0]);
  p.rect(0, 24, GROUND_W, 1, deck[1]);
  for (let x = 4; x < GROUND_W; x += 16) {
    for (const y of [11, 37]) {
      p.px(x, y, deck[4]);
      p.px(x + 1, y + 1, deck[0]);
    }
  }
  // grating rows 44..60: holes with bars
  for (let y = 44; y < 60; y++) {
    for (let x = 0; x < GROUND_W; x++) {
      p.px(x, y, x % 6 === 0 ? INDUSTRIAL.gunmetal[2] : INDUSTRIAL.hole);
    }
  }
  p.rect(0, 44, GROUND_W, 1, INDUSTRIAL.gunmetal[4]);
  // lower pipe run rows 64..72 with flanges
  for (let t = 0; t < 7; t++) {
    const c = t < 2 ? S[4] : t < 4 ? S[3] : t < 6 ? S[2] : S[1];
    p.rect(0, 64 + t, GROUND_W, 1, c);
  }
  for (let x = 0; x < GROUND_W; x += 40) p.rect(x + 6, 62, 3, 11, S[1]);
  // rust streaks from the deck
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(r() * GROUND_W);
    const len = 4 + Math.floor(r() * 16);
    for (let k = 0; k < len; k++) p.px(x, 44 + k, INDUSTRIAL.rust[2 + (k % 2)], 230);
  }
  // light grit on the deck
  p.noise(9, 0.03, deck.slice(1, 4));
  darken(p, 44, GROUND_H, INDUSTRIAL.shadow, 0.6);
  return p;
}

function groundEdge(theme: StageTheme): Pix {
  // Vertical cliff face for the pit side. Same rows as the ground tile.
  const p = new Pix(EDGE_W, GROUND_H);
  if (theme === 'snow') return snowGroundEdge();
  if (theme === 'jungle') {
    for (let y = 0; y < GROUND_H; y++) {
      for (let x = 0; x < EDGE_W; x++) {
        const band = y < GROUND_LIP_ROWS + 3 ? JUNGLE.grassTop[3] : JUNGLE.dirt[Math.max(0, 3 - Math.floor((y - 7) / 16))];
        p.px(x, y, x === EDGE_W - 1 ? JUNGLE.dirt[0] : band);
      }
    }
    p.line(2, GROUND_LIP_ROWS + 3, 3, 30, JUNGLE.root[1]);
    p.px(5, 42, JUNGLE.rock[2]);
    p.px(4, 43, JUNGLE.rock[3]);
    p.px(2, 66, JUNGLE.rock[1]);
  } else {
    for (let y = 0; y < GROUND_H; y++) {
      for (let x = 0; x < EDGE_W; x++) {
        let c = INDUSTRIAL.steel[y < 9 ? 1 : 2];
        if (y < GROUND_LIP_ROWS + 4) c = (y & 2) ? INDUSTRIAL.hazardA : INDUSTRIAL.hazardB;
        if (x === EDGE_W - 1) c = INDUSTRIAL.gunmetal[0];
        p.px(x, y, c);
      }
    }
    for (let y = 12; y < GROUND_H; y += 18) {
      p.px(2, y, INDUSTRIAL.steel[4]);
      p.px(2, y + 1, INDUSTRIAL.steel[0]);
    }
    p.rect(0, 64, EDGE_W, 3, INDUSTRIAL.rust[1]);
  }
  return p;
}

// ---------- snow terrain ----------

/** Periodic noise over one terrain tile width (scenery-primitives periodic uses TILE_W). */
function tilePeriodic(x: number, period: number, seed: number): number {
  const a = Math.sin((2 * Math.PI * (3 + (seed % 5)) * x) / period + seed * 1.7);
  const b = Math.sin((2 * Math.PI * (7 + (seed % 7)) * x) / period + seed * 2.9);
  const c = Math.sin((2 * Math.PI * (17 + (seed % 9)) * x) / period + seed * 0.6);
  return a * 0.55 + b * 0.3 + c * 0.15;
}

function snowGround(): Pix {
  const p = new Pix(GROUND_W, GROUND_H);
  const r = rng(341);
  const { snow, ice, earth, rock } = SNOW;

  // frozen earth body with strata and blue ice lenses
  for (let y = GROUND_LIP_ROWS; y < GROUND_H; y++) {
    for (let x = 0; x < GROUND_W; x++) {
      const wob = Math.round(periodic(x, 21) * 1.5);
      const yy = y + wob;
      let idx = 2 + Math.floor((yy - GROUND_LIP_ROWS) / 16);
      if (yy > 46) idx += 1;
      const c = earth[Math.max(0, Math.min(4, idx))];
      let col = c;
      // blue ice lenses: two wide wavy bands with a dithered icy sheen
      const band1 = Math.sin((yy - 18) * 0.42 + Math.sin((x / GROUND_W) * Math.PI * 4) * 0.8);
      const band2 = Math.sin((yy - 54) * 0.38 + Math.sin((x / GROUND_W) * Math.PI * 6 + 1.3) * 0.9);
      const iceBand = band1 > 0.72 || band2 > 0.76;
      if (iceBand && ((x + y) & 1) === 0 || (band1 > 0.9 || band2 > 0.92)) {
        const iceIdx = y < 40 ? 2 : 1;
        col = mixColor(col, ice[iceIdx], 0.7);
      }
      // fine horizontal strata seams
      if ((yy % 13) === 0 && ((x + yy) & 1) === 0) col = mixColor(col, earth[0], 0.55);
      p.px(x, y, col);
    }
  }
  // embedded rocks with lit upper-left face and dithered body
  for (let i = 0; i < 18; i++) {
    const x = r() * GROUND_W;
    const y = 16 + r() * 54;
    const rx = 1.6 + r() * 3.2;
    const ry = 1.2 + r() * 2.0;
    wrapPer(x, rx + 2, GROUND_W, (cx) => p.ellipse(cx, y, rx, ry, rock, { dither: true }));
    // lit rim on the upper-left
    wrapPer(x - rx * 0.35, 1, GROUND_W, (cx) => p.px(cx, Math.round(y - ry * 0.6), rock[4]));
  }
  // faint cracks through the ice
  for (let i = 0; i < 7; i++) {
    const x = Math.round(r() * GROUND_W);
    const y = 20 + Math.floor(r() * 44);
    const len = 4 + Math.floor(r() * 8);
    let dx = 0;
    for (let k = 0; k < len; k++) {
      if (k % 2 === 0) dx += r() < 0.5 ? -1 : 1;
      wrapPer(x + dx, 1, GROUND_W, (cx) => p.px(cx, y + k, mixColor(ice[3], rock[0], 0.5), 200));
    }
  }

  // thick rounded snow cap rising above the walk line, with a wavy lower edge
  for (let x = 0; x < GROUND_W; x++) {
    const edge = 10 + Math.round(tilePeriodic(x, GROUND_W, 33) * 1.8) + Math.round(Math.sin((x / GROUND_W) * Math.PI * 4 + 0.4) * 1.3);
    for (let y = 0; y < edge; y++) {
      let idx: number;
      if (y === 0) idx = 4;
      else if (y === 1) idx = r() < 0.25 ? 4 : 3;
      else if (y < 4) idx = 3;
      else if (y < edge - 2) idx = ((x + y) & 1) === 0 ? 3 : 2;
      else if (y < edge - 1) idx = 2;
      else idx = 1;
      // light from upper left: left-facing curves a bit brighter
      const lit = Math.sin((x / GROUND_W) * Math.PI * 2 + 0.8);
      if (y > 1 && lit < -0.35 && idx < 4 && ((x + y) & 1) === 0) idx += 1;
      p.px(x, y, snow[idx]);
    }
    // dark blue shadow lip just under the cap
    p.px(x, edge, mixColor(earth[2], snow[0], 0.45));
    if (r() < 0.16) p.px(x, edge + 1, snow[0]);
    if (r() < 0.1) p.px(x, edge + 2, mixColor(earth[2], snow[0], 0.3));
  }
  // small wind-blown snow grains on the top face
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(r() * GROUND_W);
    const y = 1 + Math.floor(r() * 3);
    p.px(x, y, snow[4]);
  }
  darken(p, 58, GROUND_H, SNOW.shadow, 0.5);
  return p;
}

function snowGroundEdge(): Pix {
  const p = new Pix(EDGE_W, GROUND_H);
  const r = rng(342);
  const { snow, ice, earth, rock, icicle } = SNOW;
  // frozen cliff face: cold earth and blue ice bands, darker at the outer edge
  for (let y = 0; y < GROUND_H; y++) {
    for (let x = 0; x < EDGE_W; x++) {
      const strata = Math.floor((y + 5) / 13);
      let c = earth[Math.max(0, Math.min(4, 1 + (strata % 3)))];
      if (Math.sin((y - 22) * 0.33) > 0.45) c = mixColor(c, ice[2], 0.65);
      if (Math.sin((y - 58) * 0.29) > 0.55) c = mixColor(c, ice[1], 0.7);
      if ((y % 11) === 0 && x % 2 === 0) c = mixColor(c, earth[0], 0.6);
      if (x === EDGE_W - 1) c = mixColor(c, SNOW.shadow, 0.65);
      else if (x === 0) c = mixColor(c, snow[1], 0.18);
      p.px(x, y, c);
    }
  }
  // embedded rock flecks
  for (let i = 0; i < 5; i++) {
    const y = 18 + Math.floor(r() * 52);
    const x = 2 + Math.floor(r() * 4);
    p.px(x, y, rock[3]);
    p.px(x + 1, y, rock[2]);
    p.px(x, y + 1, rock[1]);
  }
  // overhanging snow cap across the top
  const capRows = [6, 7, 7, 8, 7, 6, 5, 4];
  for (let x = 0; x < EDGE_W; x++) {
    const rows = capRows[x];
    for (let y = 0; y < rows; y++) {
      const idx = y === 0 ? 4 : y === 1 ? 3 : y < rows - 2 ? 2 : 1;
      p.px(x, y, snow[idx]);
    }
    p.px(x, rows, mixColor(earth[1], snow[0], 0.5));
  }
  // icicles hanging from the cap
  const cols = [1, 3, 5, 6];
  const lens = [10, 6, 13, 5];
  for (let i = 0; i < cols.length; i++) {
    const x = cols[i];
    const start = capRows[x] + 1;
    for (let k = 0; k < lens[i]; k++) {
      const c = k < 3 ? icicle[3] : k < lens[i] - 2 ? icicle[2] : icicle[1];
      p.px(x, start + k, c);
      if (k < lens[i] / 2) p.px(x + 1, start + k, icicle[1]);
    }
  }
  return p;
}

// ---------- platforms ----------

function jungleBody(): Pix {
  // horizontal log bridge: moss crown, bark lines along the length, rope lashings every 24 px
  const p = new Pix(PLAT_W, PLAT_H);
  const r = rng(321);
  const bark = JUNGLE.logBark;
  for (let y = 0; y < PLAT_H; y++) {
    for (let x = 0; x < PLAT_W; x++) {
      let c: number;
      if (y < 2) c = JUNGLE.moss[3 + (r() < 0.3 ? 0 : 1) - (y === 0 && r() < 0.4 ? 1 : 0)];
      else if (y < 14) {
        // long bark lines: each row has its own tone, with a slow periodic wobble (period = tile)
        const wob = Math.round(Math.sin((2 * Math.PI * x) / PLAT_W + y) * 0.6);
        c = bark[Math.max(0, Math.min(4, 1 + ((y + wob) % 3) + (y % 5 === 0 ? 1 : 0)))];
      } else c = bark[0];
      p.px(x, y, c);
    }
  }
  // moss drips over the top edge
  for (let x = 0; x < PLAT_W; x += 2) {
    if (r() < 0.55) p.px(x, 2, JUNGLE.moss[2]);
    if (r() < 0.2) p.px(x, 3, JUNGLE.moss[1]);
  }
  // rope lashings: diagonal wraps every 24 px (wrap-safe because 24 divides 96)
  for (let lx = 6; lx < PLAT_W; lx += 24) {
    for (let y = 4; y < 13; y++) {
      const x = lx + ((y - 4) % 4 < 2 ? (y - 4) % 4 : 3 - ((y - 4) % 4));
      p.px(x, y, 0xc89a58);
      p.px(x + 1, y, 0x8a6030);
    }
  }
  // dark seam where the logs meet the underside
  p.rect(0, 14, PLAT_W, 2, bark[0]);
  return p;
}

function industrialBody(): Pix {
  const p = new Pix(PLAT_W, PLAT_H);
  const S = INDUSTRIAL.steel;
  const G = INDUSTRIAL.gunmetal;
  for (let y = 0; y < PLAT_H; y++) {
    for (let x = 0; x < PLAT_W; x++) {
      p.px(x, y, y < 2 ? S[4] : y < 4 ? S[3] : y < 12 ? G[2] : G[1]);
    }
  }
  // truss: diagonal lattice between two chords
  for (let x = 0; x < PLAT_W; x += 8) {
    p.line(x, 4, x + 8, 11, G[3]);
    p.line(x + 8, 4, x, 11, G[0]);
  }
  for (let x = 0; x < PLAT_W; x += 16) p.rect(x, 4, 1, 8, G[4]);
  // walkway grip: fine hatching on the top chord
  for (let x = 0; x < PLAT_W; x += 4) p.px(x + 1, 1, S[2]);
  p.rect(0, 12, PLAT_W, 4, G[0]);
  for (let x = 6; x < PLAT_W; x += 24) {
    p.px(x, 13, S[2]);
    p.px(x + 12, 13, S[2]);
  }
  return p;
}

function jungleUnderside(): Pix {
  const p = new Pix(PLAT_W, UNDER_H);
  const r = rng(331);
  for (let x = 4; x < PLAT_W; x += 10 + Math.floor(r() * 9)) {
    const len = 4 + Math.floor(r() * 7);
    const sway = Math.floor(r() * 3) - 1;
    for (let i = 0; i < len; i++) {
      wrapPer(x + (i % 4 === 0 ? sway : 0), 1, PLAT_W, (cx) => p.px(cx, i, JUNGLE.vine[1]));
      if (i % 3 === 2) {
        wrapPer(x + 1, 2, PLAT_W, (cx) => p.ellipse(cx, i, 2, 1, JUNGLE.vine, { dither: false }));
      }
    }
  }
  return p;
}

function industrialUnderside(): Pix {
  const p = new Pix(PLAT_W, UNDER_H);
  const G = INDUSTRIAL.gunmetal;
  for (let x = 0; x < PLAT_W; x += 12) {
    p.line(x, 0, x + 6, 6, G[1]);
    p.line(x + 6, 6, x + 12, 0, G[1]);
    p.px(x + 5, 1, G[3]);
  }
  p.rect(0, 0, PLAT_W, 1, G[2]);
  for (let x = 2; x < PLAT_W; x += 24) p.rect(x, 9, 2, 3, INDUSTRIAL.rust[2]);
  return p;
}

function snowBody(): Pix {
  const p = new Pix(PLAT_W, PLAT_H);
  const r = rng(351);
  const { snow, timber, shadow } = SNOW;
  // timber beam underside rows 5..15
  for (let y = 5; y < PLAT_H; y++) {
    for (let x = 0; x < PLAT_W; x++) {
      const grain = Math.round(Math.sin((2 * Math.PI * x) / PLAT_W * 6 + y * 0.7) * 0.8);
      let idx = 1 + ((y + grain + (y % 3 === 0 ? 1 : 0)) % 3);
      if (y >= 13) idx = Math.max(0, idx - 1);
      let c = timber[idx];
      // cold blue rim light along the underside
      if (y === 13 && ((x + y) % 5 === 0)) c = mixColor(c, snow[0], 0.5);
      if (y >= 15) c = mixColor(c, shadow, 0.45);
      p.px(x, y, c);
    }
  }
  // plank joints every 24 px (divides 96, wrap-safe)
  for (let jx = 0; jx < PLAT_W; jx += 24) {
    for (let y = 5; y < PLAT_H - 1; y++) p.px(jx, y, timber[0]);
    p.px(jx + 1, 6, timber[2]);
    p.px(jx + 1, 7, timber[1]);
  }
  // snow cap rows 0..6 with rounded lower edge
  for (let x = 0; x < PLAT_W; x++) {
    const edge = 5 + Math.round(tilePeriodic(x, PLAT_W, 44) * 1.4);
    for (let y = 0; y < edge; y++) {
      let idx: number;
      if (y === 0) idx = 4;
      else if (y === 1) idx = r() < 0.2 ? 4 : 3;
      else if (y < 3) idx = 3;
      else if (y < edge - 1) idx = ((x + y) & 1) === 0 ? 3 : 2;
      else idx = 1;
      p.px(x, y, snow[idx]);
    }
    p.px(x, edge, mixColor(timber[2], snow[0], 0.55));
    if (r() < 0.14) p.px(x, edge + 1, snow[0]);
  }
  // snow lumps on top
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(r() * PLAT_W);
    const rx = 2 + r() * 2;
    wrapPer(x, rx + 2, PLAT_W, (cx) => p.ellipse(cx, 1.5, rx, 1.1, snow.slice(2), { dither: true }));
  }
  return p;
}

function snowUnderside(): Pix {
  const p = new Pix(PLAT_W, UNDER_H);
  const r = rng(352);
  const { icicle, snow } = SNOW;
  // snow fringe along the beam's bottom edge (row 0..1), wrap-safe
  for (let x = 0; x < PLAT_W; x++) {
    const fringe = 1 + Math.round(tilePeriodic(x, PLAT_W, 54) * 0.8);
    for (let y = 0; y < fringe; y++) p.px(x, y, y === 0 ? snow[2] : snow[1]);
  }
  // icicles hanging from the fringe at regular-ish intervals
  let x = 4 + Math.floor(r() * 4);
  while (x < PLAT_W) {
    const len = 3 + Math.floor(r() * 7);
    for (let k = 0; k < len; k++) {
      const c = k < 2 ? icicle[2] : k < len - 2 ? icicle[1] : icicle[0];
      wrapPer(x, 1, PLAT_W, (cx) => p.px(cx, 2 + k, c));
      if (k < 2) wrapPer(x + 1, 1, PLAT_W, (cx) => p.px(cx, 2 + k, icicle[0]));
    }
    x += 9 + Math.floor(r() * 9);
  }
  return p;
}

function capTex(theme: StageTheme, left: boolean): Pix {
  // 8 x 16 end cap. Jungle: a round log end (cut face with rings). Industrial: bevelled steel end.
  const p = new Pix(CAP_W, PLAT_H);
  if (theme === 'snow') {
    const { snow, timber } = SNOW;
    const { icicle } = SNOW;
    for (let y = 0; y < PLAT_H; y++) {
      for (let x = 0; x < CAP_W; x++) {
        const col = left ? x : CAP_W - 1 - x;
        let c: number;
        if (y < 5) {
          // rounded snow cap, bright at upper-left
          c = y === 0 ? snow[4] : y === 1 ? snow[3] : y < 3 ? snow[2] : snow[1];
          if (col === 7 && y < 3) c = snow[2];
          if (col === 0 && y < 4) c = snow[4];
        } else if (y < 6) {
          c = timber[2];
        } else {
          c = y < 12 ? timber[1 + ((col + y) % 2)] : timber[0];
          if (y >= 13) c = mixColor(timber[0], SNOW.shadow, 0.5);
          if (col === 0) c = timber[y < 12 ? 3 : 1];
          if (col === CAP_W - 1) c = timber[0];
        }
        p.px(x, y, c);
      }
    }
    // tiny icicle at the outer bottom corner
    const ix = left ? 1 : CAP_W - 2;
    p.px(ix, PLAT_H - 1, icicle[1]);
    p.px(ix, PLAT_H, icicle[0]);
    return p;
  }
  for (let y = 0; y < PLAT_H; y++) {
    for (let x = 0; x < CAP_W; x++) {
      const col = left ? x : CAP_W - 1 - x;
      let c: number;
      if (theme === 'jungle') {
        // ellipse of the log end: centre at the outer edge, radii 7 (rows) and 9 (cols)
        const dx = (col - 0) / 9;
        const dy = (y + 0.5 - PLAT_H / 2) / (PLAT_H / 2 + 0.5);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1) continue;
        c = d > 0.86 ? JUNGLE.logBark[0] : d > 0.7 ? JUNGLE.logBark[1] : d > 0.5 ? JUNGLE.logBark[2] : d > 0.25 ? JUNGLE.logBark[3] : JUNGLE.logBark[4];
        if (y < 2 && d > 0.6) c = JUNGLE.moss[3];
      } else {
        const g = INDUSTRIAL.gunmetal;
        c = y < 2 ? INDUSTRIAL.steel[4] : y < 4 ? INDUSTRIAL.steel[3] : y < 12 ? g[2] : g[1];
        if (col === 0) c = g[0];
      }
      p.px(x, y, c);
    }
  }
  return p;
}

const frameCache = new Map<StageTheme, TerrainFrames>();

const TERRAIN_BUILDERS: Record<StageTheme, () => TerrainFrames> = {
  jungle: () => ({
    ground: jungleGround(),
    groundEdge: groundEdge('jungle'),
    platform: jungleBody(),
    platformUnder: jungleUnderside(),
    capL: capTex('jungle', true),
    capR: capTex('jungle', false),
  }),
  industrial: () => ({
    ground: industrialGround(),
    groundEdge: groundEdge('industrial'),
    platform: industrialBody(),
    platformUnder: industrialUnderside(),
    capL: capTex('industrial', true),
    capR: capTex('industrial', false),
  }),
  snow: () => ({
    ground: snowGround(),
    groundEdge: groundEdge('snow'),
    platform: snowBody(),
    platformUnder: snowUnderside(),
    capL: capTex('snow', true),
    capR: capTex('snow', false),
  }),
};

/** Bake (or reuse) the terrain tiles for a theme. */
export function terrainFrames(theme: StageTheme): TerrainFrames {
  const hit = frameCache.get(theme);
  if (hit) return hit;
  const frames = TERRAIN_BUILDERS[theme]();
  frameCache.set(theme, frames);
  return frames;
}

export function clearTerrainFrames(): void {
  frameCache.clear();
}
