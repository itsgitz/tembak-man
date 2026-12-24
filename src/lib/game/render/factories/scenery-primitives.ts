// Scenery painting primitives. Pure Pix, no three. Used by scenery-layers.ts.
//
// Coordinate system: a layer tile is TILE_W px wide (28 units) and TILE_H px tall.
// Row 0 is world y = TOP_Y. One unit = 16 px. Every helper that places a shape
// near a tile edge draws the wrapped copies too, so each tile repeats seamlessly.

import { Pix, rng } from '../pixel/pix.js';
import type { Ramp } from '../pixel/pix.js';

export const TILE_W = 448;
export const TILE_H = 288;
export const TOP_Y = 14;
export const GROUND_Y = 1;

/** Tile row for a world y value. */
export function rowOf(worldY: number): number {
  return Math.round((TOP_Y - worldY) * 16);
}

export const GROUND_ROW = rowOf(GROUND_Y); // 208

/** Calls fn once for every horizontal copy (-W, 0, +W) that can touch the tile. */
export function wrapX(x: number, halfW: number, fn: (cx: number) => void): void {
  for (const d of [-TILE_W, 0, TILE_W]) {
    const cx = x + d;
    if (cx + halfW >= -1 && cx - halfW <= TILE_W + 1) fn(cx);
  }
}

/** Periodic value noise in [-1, 1]: integer frequencies only, so it repeats every TILE_W. */
export function periodic(x: number, seed: number): number {
  const a = Math.sin((2 * Math.PI * (3 + (seed % 5)) * x) / TILE_W + seed * 1.7);
  const b = Math.sin((2 * Math.PI * (7 + (seed % 7)) * x) / TILE_W + seed * 2.9);
  const c = Math.sin((2 * Math.PI * (17 + (seed % 9)) * x) / TILE_W + seed * 0.6);
  return (a * 0.55 + b * 0.3 + c * 0.15);
}

/** Lit index on a ramp for a sphere normal. Light upper-right-front, matches pix.ts. */
const LX = 0.35;
const LY = -0.75;
const LZ = 0.55;
const LL = Math.hypot(LX, LY, LZ);
export function litIndex(nx: number, ny: number, nz: number, n: number): number {
  const dot = Math.max(0, (nx * LX + ny * LY + nz * LZ) / LL);
  const v = 0.12 + 0.88 * dot;
  return Math.max(0, Math.min(n - 1, Math.floor(v * n)));
}

/** Small integer hash, deterministic. Used for per-segment facet tones. */
export function hash32(n: number): number {
  let h = Math.imul(n ^ 0x5bd1e995, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Blend two 0xRRGGBB colours. */
export function mixColor(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * k;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/* ---------- sky ---------- */

/**
 * Paints a banded, ordered-dithered sky. indexAt returns a float in [0, palette.length - 1];
 * the palette is quantised with a 2x2 Bayer threshold so band edges dither.
 */
export function paintSky(w: number, h: number, palette: number[], indexAt: (x: number, y: number) => number): Pix {
  const p = new Pix(w, h);
  const n = palette.length;
  const BAYER = [
    [0.125, 0.625],
    [0.875, 0.375],
  ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.max(0, Math.min(n - 1.0001, indexAt(x, y)));
      const base = Math.floor(v);
      const frac = v - base;
      const idx = frac > BAYER[y & 1][x & 1] ? Math.min(n - 1, base + 1) : base;
      p.px(x, y, palette[idx]);
    }
  }
  return p;
}

/* ---------- clouds / smoke ---------- */

function paintPuff(p: Pix, cx: number, cy: number, rad: number, ramp: Ramp): void {
  const n = ramp.length;
  for (let y = Math.floor(cy - rad) - 1; y <= Math.ceil(cy + rad) + 1; y++) {
    for (let x = Math.floor(cx - rad) - 1; x <= Math.ceil(cx + rad) + 1; x++) {
      const nx = (x + 0.5 - cx) / rad;
      const ny = (y + 0.5 - cy) / rad;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      let idx = litIndex(nx, ny, nz, n);
      if (ny > 0.5) idx = Math.max(0, idx - 2); // shaded underside
      else if (ny > 0.15) idx = Math.max(0, idx - 1);
      // soft, dithered rim: half the rim pixels are left out (checker), so the edge reads as transparent
      if (d2 > 0.7 && ((x + y) & 1) === 1) continue;
      p.px(x, y, ramp[idx]);
    }
  }
}

/** Cumulus cluster centred on cx, base near baseRow, width w, height h. Puffs are soft and shaded. */
export function cumulus(p: Pix, cx: number, baseRow: number, w: number, h: number, ramp: Ramp, seed: number): void {
  const r = rng(seed);
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const dome = Math.sin(Math.PI * t);
    const rad = h * (0.3 + 0.34 * dome) * (0.85 + r() * 0.3);
    const x = cx - w / 2 + t * w + (r() - 0.5) * w * 0.06;
    const y = baseRow - rad * 0.8 - dome * h * 0.18;
    wrapX(x, rad + 2, (px) => paintPuff(p, px, y, rad, ramp));
  }
  // a few small puffs on top give the crown its lumpy outline
  for (let i = 0; i < 3; i++) {
    const x = cx - w * 0.3 + r() * w * 0.6;
    const rad = h * (0.18 + r() * 0.12);
    const y = baseRow - h * 0.55 - r() * h * 0.3;
    wrapX(x, rad + 2, (px) => paintPuff(p, px, y, rad, ramp));
  }
}

/* ---------- mountains ---------- */

export interface Peak {
  /** centre x (px, 0..TILE_W) */
  x: number;
  /** height above base (px) */
  h: number;
  /** half width at the base (px) */
  w: number;
}

function ridgeFromPeaks(x: number, peaks: Peak[]): number {
  let best = 0;
  for (const pk of peaks) {
    let dx = (((x - pk.x) % TILE_W) + TILE_W) % TILE_W;
    if (dx > TILE_W / 2) dx = TILE_W - dx;
    if (dx >= pk.w) continue;
    const v = pk.h * Math.pow(1 - dx / pk.w, 0.85);
    if (v > best) best = v;
  }
  return best;
}

/** Ridge height in px above the base, with a small periodic wobble. */
export function ridgeHeight(x: number, peaks: Peak[], seed: number): number {
  const base = ridgeFromPeaks(x, peaks);
  if (base <= 0) return 0;
  return base + 5 * periodic(x, seed) + 2 * periodic(x * 3, seed + 3);
}

/**
 * Hazy mountain range. Right-facing flanks are sunlit (lighter), left flanks in shade.
 * Facets are 8 px bands with a hashed tone, so the range reads as cut stone.
 */
export function mountains(p: Pix, baseRow: number, peaks: Peak[], ramp: Ramp, seed: number): void {
  const n = ramp.length;
  for (let x = 0; x < TILE_W; x++) {
    const h = ridgeHeight(x, peaks, seed);
    if (h <= 0) continue;
    const hl = ridgeHeight(x - 1, peaks, seed);
    const hr = ridgeHeight(x + 1, peaks, seed);
    const lit = hr < hl; // ridge falls to the right: the right flank faces the light
    const top = Math.round(baseRow - h);
    const span = Math.max(1, baseRow - top);
    for (let y = top; y < baseRow; y++) {
      const depth = (y - top) / span;
      // sunlit flanks stay bright near the crest and fall into a cool shadow lower down
      let idx = lit ? n - 2 : n - 4;
      idx -= Math.floor(depth * 2.4);
      if (y === top) idx = lit ? n - 1 : n - 3; // crest highlight
      p.px(x, y, ramp[Math.max(0, Math.min(n - 1, idx))]);
    }
  }
  // gullies: dark diagonal runs from each crest down the shadow side
  for (const pk of peaks) {
    const top = Math.round(baseRow - pk.h);
    for (const side of [-1, 1]) {
      const gx0 = pk.x + side * pk.w * 0.12;
      const gx1 = pk.x + side * pk.w * 0.52;
      const gy1 = baseRow - pk.h * 0.35;
      wrapX(gx0, pk.w, (cx0) => {
        const dx = cx0 - gx0;
        // draw only the part that lies on the ridge body, never in the sky above it
        const steps = 24;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const gx = Math.round(gx0 + dx + (gx1 - gx0) * t);
          const gy = Math.round(top + 4 + (gy1 - top - 4) * t);
          const ridgeTop = Math.round(baseRow - ridgeHeight(gx, peaks, seed));
          if (gy >= ridgeTop + 2 && gx >= 0 && gx < TILE_W) p.px(gx, gy, ramp[0]);
        }
      });
    }
  }
}

/** Thin white-blue waterfall running down a slope. Wrap-safe. */
export function waterfall(p: Pix, x: number, topRow: number, botRow: number, w: number, ramp: Ramp): void {
  for (let y = topRow; y < botRow; y++) {
    const sway = Math.round(1.2 * Math.sin(y * 0.4));
    const idx = y % 3 === 0 ? ramp.length - 1 : ramp.length - 2;
    wrapX(x + sway, w, (cx) => p.rect(Math.round(cx - w / 2), y, w, 1, ramp[idx]));
  }
}

/* ---------- canopy ridge ---------- */

/* ---------- trees, palms, vines ---------- */

/** Vertical vine with little leaves hanging from (x, y0). */
export function vine(p: Pix, x: number, y0: number, len: number, leaf: Ramp, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < len; i++) {
    const sway = Math.round(Math.sin(i * 0.25 + seed) * 1.2);
    const px = x + sway;
    wrapX(px, 2, (cx) => p.px(cx, y0 + i, leaf[1]));
    if (i % 4 === 2 && r() < 0.8) {
      const side = r() < 0.5 ? -1 : 1;
      wrapX(px + side, 2, (cx) => p.ellipse(cx + side * 1.2, y0 + i, 2, 1.4, leaf, { dither: false }));
    }
  }
}

/** Palm: curved segmented trunk and a crown of drooping fronds. */
export function palm(p: Pix, x: number, baseRow: number, h: number, lean: number, leaf: Ramp, wood: Ramp, seed: number): void {
  const r = rng(seed);
  const steps = 18;
  let prev: [number, number] = [x, baseRow];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x + lean * t * t;
    const py = baseRow - h * t;
    const rad = 3.2 * (1 - t * 0.55);
    const pr = prev;
    wrapX(pr[0], rad + 3, (cx) => p.capsule(cx, pr[1], px + (cx - pr[0]), py, rad + 0.3, rad, wood));
    prev = [px, py];
  }
  const hx = prev[0];
  const hy = prev[1];
  const fronds = 7;
  for (let f = 0; f < fronds; f++) {
    const a = Math.PI * (1.05 + (f / (fronds - 1)) * 0.9) + (r() - 0.5) * 0.25;
    const L = 16 + r() * 9;
    const ex = hx + Math.cos(a) * L;
    const ey = hy - Math.sin(a) * L * 0.55 + L * 0.32;
    const cxp = hx + Math.cos(a) * L * 0.5;
    const cyp = hy - Math.sin(a) * L * 0.5 - 4;
    const shade = f % 2 === 0 ? 2 : 1;
    const pts: [number, number][] = [];
    const back: [number, number][] = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const bx = (1 - t) * (1 - t) * hx + 2 * (1 - t) * t * cxp + t * t * ex;
      const by = (1 - t) * (1 - t) * hy + 2 * (1 - t) * t * cyp + t * t * ey;
      const dx = 2 * (1 - t) * (cxp - hx) + 2 * t * (ex - cxp);
      const dy = 2 * (1 - t) * (cyp - hy) + 2 * t * (ey - cyp);
      const dl = Math.hypot(dx, dy) || 1;
      const nx = -dy / dl;
      const ny = dx / dl;
      const wdt = Math.sin(Math.PI * Math.min(1, t * 1.1)) * 3.2 + 0.4;
      pts.push([bx + nx * wdt, by + ny * wdt]);
      back.push([bx - nx * wdt, by - ny * wdt]);
    }
    const poly = pts.concat(back.reverse());
    wrapX(hx, L + 2, (cx) => {
      const shift = cx - hx;
      p.poly(poly.map(([qx, qy]) => [qx + shift, qy] as [number, number]), leaf, { shade });
    });
  }
  wrapX(hx, 4, (cx) => {
    p.ellipse(cx - 1, hy + 2, 2, 2, wood);
    p.ellipse(cx + 2, hy + 3, 2, 2, wood);
  });
}

/* ---------- ground-level leaves and ferns ---------- */

/** Clump of bushes on the ground line. Calm, low, mostly dark-to-mid tones. */
export function bushClump(p: Pix, cx: number, baseRow: number, rx: number, ry: number, leaf: Ramp, seed: number): void {
  const r = rng(seed);
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const bx = cx + (i - (n - 1) / 2) * rx * 0.7 + (r() - 0.5) * 2;
    const by = baseRow - ry * 0.55 - r() * 2;
    const rrx = rx * (0.55 + r() * 0.35);
    const rry = ry * (0.7 + r() * 0.4);
    wrapX(bx, rrx + 2, (px) => p.ellipse(px, by, rrx, rry, leaf));
  }
}

/** Fern: arching fronds made of short leaflets. */
export function fern(p: Pix, x: number, baseRow: number, size: number, leaf: Ramp, seed: number): void {
  const r = rng(seed);
  const fronds = 5;
  for (let f = 0; f < fronds; f++) {
    const a = Math.PI * (0.55 + (f / (fronds - 1)) * 0.9) + (r() - 0.5) * 0.2;
    const L = size * (0.75 + r() * 0.35);
    const tipX = x + Math.cos(a) * L;
    const tipY = baseRow - Math.sin(a) * L * 0.9 + L * 0.25;
    const midX = x + Math.cos(a) * L * 0.5;
    const midY = baseRow - Math.sin(a) * L * 0.6 - 1;
    wrapX(x, L + 2, (cx) => {
      const dx = cx - x;
      p.line(Math.round(cx), baseRow, Math.round(midX + dx), Math.round(midY), leaf[1]);
      p.line(Math.round(midX + dx), Math.round(midY), Math.round(tipX + dx), Math.round(tipY), leaf[2]);
      for (let s = 1; s <= 5; s++) {
        const t = s / 6;
        const lx = (1 - t) * x + t * tipX + dx;
        const ly = (1 - t) * baseRow + t * tipY;
        p.line(Math.round(lx), Math.round(ly), Math.round(lx + 2), Math.round(ly - 2), leaf[3]);
        p.line(Math.round(lx), Math.round(ly), Math.round(lx - 2), Math.round(ly - 1), leaf[2]);
      }
    });
  }
}

/** Big foreground leaf from a base point towards a tip, with a midrib. */
export function bigLeaf(p: Pix, bx: number, by: number, tx: number, ty: number, width: number, body: Ramp, rib: number): void {
  const cxp = (bx + tx) / 2 + (ty - by) * 0.25;
  const cyp = (by + ty) / 2 - (tx - bx) * 0.15;
  const pts: [number, number][] = [];
  const back: [number, number][] = [];
  for (let s = 0; s <= 10; s++) {
    const t = s / 10;
    const x = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cxp + t * t * tx;
    const y = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cyp + t * t * ty;
    const dx = 2 * (1 - t) * (cxp - bx) + 2 * t * (tx - cxp);
    const dy = 2 * (1 - t) * (cyp - by) + 2 * t * (ty - cyp);
    const dl = Math.hypot(dx, dy) || 1;
    const nx = -dy / dl;
    const ny = dx / dl;
    const w = Math.sin(Math.PI * t) * width;
    pts.push([x + nx * w, y + ny * w]);
    back.push([x - nx * w, y - ny * w]);
  }
  p.poly(pts.concat(back.reverse()), body, { shade: 1 });
  for (let s = 1; s <= 8; s++) {
    const t = s / 9;
    const x = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cxp + t * t * tx;
    const y = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cyp + t * t * ty;
    p.px(Math.round(x), Math.round(y), rib);
  }
}

/* ---------- jungle landmarks ---------- */

/** Thatched hut on posts. */
export function thatchHut(p: Pix, cx: number, baseRow: number, w: number, h: number, straw: Ramp, wood: Ramp): void {
  wrapX(cx, w / 2 + 4, (x0) => {
    const roofBase = baseRow - h * 0.55;
    p.rect(Math.round(x0 - w / 2 + 2), Math.round(baseRow - h * 0.55), Math.round(w - 4), Math.round(h * 0.55), wood[1]);
    p.rect(Math.round(x0 - w / 2 + 2), Math.round(baseRow - h * 0.55), 2, Math.round(h * 0.55), wood[0]);
    p.poly([[x0 - w / 2 - 3, roofBase], [x0, baseRow - h], [x0 + w / 2 + 3, roofBase]], straw, { shade: 2 });
    p.poly([[x0 - w / 2 - 3, roofBase], [x0 + w / 2 + 3, roofBase], [x0 + w / 2 + 3, roofBase + 2], [x0 - w / 2 - 3, roofBase + 2]], straw, { shade: 0 });
    p.rect(Math.round(x0 - 3), Math.round(baseRow - 9), 6, 9, 0x1a1420);
  });
}

/** Crashed propeller plane, tilted nose-down, rusty. */
export function wreckPlane(p: Pix, x: number, baseRow: number, olive: Ramp, rust: Ramp): void {
  wrapX(x, 46, (cx) => {
    // fuselage
    p.capsule(cx - 22, baseRow - 9, cx + 14, baseRow - 6, 5, 4.2, olive);
    // cockpit glass
    p.ellipse(cx + 8, baseRow - 9, 2.5, 2, [0x1c2a3a, 0x3a5a6a, 0x6a9aa8, 0xa8d0d0, 0xe0f0f0], { dither: false });
    // tail fin
    p.poly([[cx - 22, baseRow - 9], [cx - 30, baseRow - 22], [cx - 25, baseRow - 22], [cx - 16, baseRow - 9]], olive, { shade: 2 });
    // wing sweeping up-left
    p.poly([[cx - 6, baseRow - 8], [cx + 10, baseRow - 6], [cx - 4, baseRow - 24], [cx - 12, baseRow - 24]], olive, { shade: 3 });
    // propeller blur, broken
    p.line(cx + 17, baseRow - 14, cx + 19, baseRow - 2, rust[3]);
    p.line(cx + 18, baseRow - 14, cx + 16, baseRow - 1, rust[2]);
    // rust streaks
    for (let i = 0; i < 6; i++) {
      p.px(cx - 14 + i * 4, baseRow - 6 - (i % 2), rust[2]);
    }
    // wheel
    p.ellipse(cx + 1, baseRow - 2, 2.4, 2.4, [0x1a1a1a, 0x2a2a2a, 0x3a3a3a, 0x4a4a4a, 0x5a5a5a]);
  });
}

/* ---------- factories, towers, machinery ---------- */

/** Saw-tooth roof hall with lit windows. */
export function factoryHall(p: Pix, x: number, baseRow: number, w: number, h: number, body: Ramp, lit: number, seed: number): void {
  const r = rng(seed);
  const n = body.length;
  wrapX(x, w / 2 + 2, (x0) => {
    const left = Math.round(x0 - w / 2);
    const right = left + Math.round(w);
    const roofTop = baseRow - h;
    // body with vertical tone
    for (let y = roofTop; y < baseRow; y++) {
      const depth = (y - roofTop) / h;
      const idx = Math.max(0, n - 2 - Math.floor(depth * 2.5));
      p.rect(left, y, right - left, 1, body[idx]);
    }
    // saw-tooth roof
    const step = 12;
    for (let sx = left; sx < right; sx += step) {
      p.poly([[sx, roofTop], [sx + step, roofTop - 6], [sx + step, roofTop]], body, { shade: n - 1 });
    }
    p.rect(left, roofTop, right - left, 2, body[n - 1]);
    // windows: lit only above the calm band (y > 4), so the zone behind actors stays quiet
    const calmRow = rowOf(4);
    for (let wx = left + 4; wx < right - 6; wx += 10) {
      for (let wy = roofTop + 7; wy < baseRow - 5; wy += 8) {
        const on = wy < calmRow && r() < 0.75;
        p.rect(wx, wy, 5, 4, on ? lit : body[1]);
        if (on) p.rect(wx, wy + 3, 5, 1, body[1]);
      }
    }
    // pipe along the wall
    p.rect(left, baseRow - 4, right - left, 2, body[1]);
  });
}

/** Lattice tower: outline frame with cross braces. */
export function lattice(p: Pix, x: number, baseRow: number, w: number, h: number, steel: Ramp): void {
  wrapX(x, w / 2 + 2, (x0) => {
    const left = Math.round(x0 - w / 2);
    const top = Math.round(baseRow - h);
    p.rect(left, top, 1, Math.round(h), steel[2]);
    p.rect(left + Math.round(w) - 1, top, 1, Math.round(h), steel[2]);
    for (let y = top; y < baseRow; y += 8) {
      p.rect(left, y, Math.round(w), 1, steel[1]);
    }
    for (let y = top; y + 8 <= baseRow; y += 8) {
      p.line(left, y + 8, left + Math.round(w) - 1, y, steel[1]);
    }
    p.rect(left - 1, top, Math.round(w) + 2, 2, steel[3]);
  });
}

/** Gantry crane: vertical mast and jib truss. */
export function crane(p: Pix, x: number, baseRow: number, h: number, jib: number, steel: Ramp): void {
  wrapX(x, jib + 4, (x0) => {
    const topY = baseRow - h;
    p.line(Math.round(x0 - 3), baseRow, Math.round(x0 - 3), topY, steel[2]);
    p.line(Math.round(x0 + 3), baseRow, Math.round(x0 + 3), topY, steel[2]);
    for (let y = topY; y < baseRow; y += 7) p.line(Math.round(x0 - 3), y, Math.round(x0 + 3), y + 7, steel[1]);
    p.rect(Math.round(x0 - 4), topY, 9, 2, steel[3]);
    p.line(Math.round(x0), topY + 1, Math.round(x0 + jib), topY + 1, steel[3]);
    p.line(Math.round(x0), topY + 4, Math.round(x0 + jib), topY + 4, steel[2]);
    for (let xx = x0; xx < x0 + jib; xx += 6) p.line(Math.round(xx), topY + 1, Math.round(xx + 3), topY + 4, steel[1]);
    p.line(Math.round(x0 + jib - 4), topY + 4, Math.round(x0 + jib - 4), topY + 14, steel[1]);
    p.rect(Math.round(x0 + jib - 6), topY + 14, 4, 3, steel[3]);
  });
}

/** Chimney with a rim, and a brick body. */
export function chimney(p: Pix, x: number, baseRow: number, w: number, h: number, brick: Ramp): void {
  wrapX(x, w / 2 + 2, (x0) => {
    const left = Math.round(x0 - w / 2);
    const top = Math.round(baseRow - h);
    for (let y = top; y < baseRow; y++) {
      const idx = Math.max(0, brick.length - 2 - Math.floor(((y - top) / h) * 2));
      p.rect(left, y, Math.round(w), 1, brick[idx]);
    }
    p.rect(left - 2, top, Math.round(w) + 4, 3, brick[brick.length - 1]);
    for (let y = top + 6; y < baseRow; y += 6) p.rect(left, y, Math.round(w), 1, brick[0]);
  });
}

/** Vertical storage tank with a shaded cylinder and rivet rows. */
export function tank(p: Pix, x: number, baseRow: number, r: number, h: number, steel: Ramp, seed: number): void {
  const rnd = rng(seed);
  const n = steel.length;
  wrapX(x, r + 2, (x0) => {
    const top = baseRow - h;
    for (let y = Math.round(top); y < baseRow; y++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = dx / r;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
        const idx = litIndex(nx, 0, nz, n);
        p.px(Math.round(x0 + dx), y, steel[idx]);
      }
    }
    p.ellipse(x0, top, r, 2.4, steel, { dither: false });
    for (let y = top + 6; y < baseRow - 2; y += 9) {
      for (let dx = -r + 2; dx <= r - 2; dx += 3) p.px(Math.round(x0 + dx), y, steel[0]);
    }
    p.rect(Math.round(x0 - r), baseRow - 2, Math.round(r * 2), 2, steel[0]);
    void rnd;
  });
}

/** Horizontal pipe run with flanges. */
export function pipeRun(p: Pix, x0: number, x1: number, row: number, thick: number, steel: Ramp): void {
  const left = Math.round(x0);
  const width = Math.round(x1 - x0);
  for (let t = 0; t < thick; t++) {
    const idx = t < thick / 3 ? steel.length - 1 : t < (2 * thick) / 3 ? steel.length - 3 : steel.length - 4;
    p.rect(left, row + t, width, 1, steel[Math.max(0, idx)]);
  }
  for (let fx = left + 10; fx < left + width; fx += 26) {
    p.rect(fx, row - 1, 2, thick + 2, steel[1]);
  }
}

/** Chain-link fence: posts, rails, and a diamond mesh. */
export function fence(p: Pix, x0: number, x1: number, baseRow: number, h: number, steel: Ramp): void {
  const left = Math.round(x0);
  const width = Math.round(x1 - x0);
  const top = baseRow - h;
  for (let px = left; px < left + width; px += 16) {
    p.rect(px, top, 1, h, steel[2]);
  }
  p.rect(left, top, width, 1, steel[3]);
  p.rect(left, baseRow - 1, width, 1, steel[1]);
  for (let px = left; px < left + width; px += 1) {
    for (let py = top + 1; py < baseRow - 1; py++) {
      if (((px + py) & 3) === 0 || ((px - py) & 3) === 0) p.px(px, py, steel[0], 170);
    }
  }
}

/** Oil barrel, shaded cylinder with two bands. */
export function barrel(p: Pix, x: number, baseRow: number, r: number, h: number, body: Ramp, band: number): void {
  const n = body.length;
  wrapX(x, r + 1, (x0) => {
    const top = baseRow - h;
    for (let y = Math.round(top); y < baseRow; y++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = dx / r;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
        p.px(Math.round(x0 + dx), y, body[litIndex(nx, 0, nz, n)]);
      }
    }
    p.rect(Math.round(x0 - r), Math.round(top + 2), Math.round(r * 2), 1, band);
    p.rect(Math.round(x0 - r), Math.round(baseRow - 3), Math.round(r * 2), 1, band);
    p.ellipse(x0, top, r, 1.2, body, { dither: false });
  });
}

/** Wooden or steel crate, bevelled. */
export function crate(p: Pix, x: number, baseRow: number, s: number, ramp: Ramp, plank: number): void {
  wrapX(x, s / 2 + 1, (x0) => {
    const left = Math.round(x0 - s / 2);
    const top = Math.round(baseRow - s);
    p.box(left, top, Math.round(s), Math.round(s), ramp);
    p.rect(left + 2, top + 2, Math.round(s) - 4, 1, plank);
    p.rect(left + 2, top + Math.round(s) - 3, Math.round(s) - 4, 1, plank);
    p.line(left + 2, top + 2, left + Math.round(s) - 3, top + Math.round(s) - 3, plank);
  });
}

/** Glowing tower antenna and warning light on a mast. */
export function beacon(p: Pix, x: number, topRow: number, lamp: number): void {
  p.line(x, topRow, x, topRow + 10, 0x2a2430);
  p.px(x, topRow - 1, lamp);
  p.px(x - 1, topRow - 1, lamp, 110);
  p.px(x + 1, topRow - 1, lamp, 110);
}

/** Girder beam, horizontal, with a diagonal truss. */
export function girder(p: Pix, x0: number, x1: number, row: number, steel: Ramp): void {
  const left = Math.round(x0);
  const width = Math.round(x1 - x0);
  p.rect(left, row, width, 2, steel[3]);
  p.rect(left, row + 2, width, 4, steel[1]);
  p.rect(left, row + 6, width, 2, steel[0]);
  for (let x = left; x < left + width; x += 8) {
    p.line(x, row + 2, x + 6, row + 5, steel[2]);
  }
}

/** Hanging chain of links. */
export function chain(p: Pix, x: number, y0: number, links: number, steel: Ramp): void {
  for (let i = 0; i < links; i++) {
    const y = y0 + i * 3;
    const ring = i % 2 === 0 ? steel[3] : steel[1];
    p.ellipse(x, y, 1.2, 1.6, [ring], { dither: false });
    p.px(x, y, steel[0]);
  }
}

/**
 * Flat-bottomed smoke bank: layered rows of puffs whose undersides are cut at baseRow,
 * so the bank reads as a low, wide cloud deck rather than separate balls.
 */
export function smokeBank(p: Pix, cx: number, baseRow: number, w: number, h: number, ramp: Ramp, seed: number): void {
  const r = rng(seed);
  for (let row = 0; row < 3; row++) {
    const rowH = h * (1 - row * 0.25);
    const n = 6 + Math.floor(r() * 3) + row;
    const rowBase = baseRow - row * h * 0.18;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = cx - w / 2 + t * w + (r() - 0.5) * w * 0.04;
      const rad = rowH * (0.42 + r() * 0.22);
      const y = rowBase - rad * 0.7;
      wrapX(x, rad + 2, (px) => paintPuffClipped(p, px, y, rad, ramp, rowBase));
    }
  }
}

function paintPuffClipped(p: Pix, cx: number, cy: number, rad: number, ramp: Ramp, clipRow: number): void {
  const n = ramp.length;
  for (let y = Math.floor(cy - rad) - 1; y <= Math.ceil(cy + rad) + 1; y++) {
    if (y + 0.5 > clipRow) continue;
    for (let x = Math.floor(cx - rad) - 1; x <= Math.ceil(cx + rad) + 1; x++) {
      const nx = (x + 0.5 - cx) / rad;
      const ny = (y + 0.5 - cy) / rad;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      let idx = litIndex(nx, ny, nz, n);
      if (ny > 0.4) idx = Math.max(0, idx - 2);
      else if (ny > 0.0) idx = Math.max(0, idx - 1);
      if (d2 > 0.72 && ((x + y) & 1) === 1) continue;
      p.px(x, y, ramp[idx]);
    }
  }
}
