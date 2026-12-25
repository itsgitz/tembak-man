// Shared tank-space helpers for the boss painters (pure pixel code, no three, no DOM).
// Coordinates: x = px from frame centre (+ right), y = px above the ground line (bottom-centre origin).
// Each kind in this folder paints its layers with these helpers. Frames are BOSS_FW x BOSS_FH px.

import { Pix, RAMPS } from '../../pixel/pix.js';

export const BOSS_FW = 128;
export const BOSS_FH = 96;
export const BOSS_FLASH_PX = 40;
/** Main cannon muzzle, tank px. */
export const BOSS_MUZZLE_PX = { x: 61, y: 36 };
/** Turret pivot height, tank px. Turret rotates/pops about this point. */
export const BOSS_TURRET_PX = 40;
/** Cannon centreline height, tank px. */
export const BOSS_CANNON_PX = 36;

/** Shared colours: outline, scorch and dent ramps. */
export const OL = 0x120c14;
export const SCORCH: readonly number[] = [OL, 0x1c1e34, 0x22263a, 0x3a3a48];
export const DENT: readonly number[] = [OL, 0x180a26, 0x281240];

export const X = (x: number) => BOSS_FW / 2 + x;
export const Y = (y: number) => BOSS_FH - y;

export function poly(p: Pix, pts: readonly (readonly [number, number])[], ramp: readonly number[], shade?: number): void {
  const px: [number, number][] = pts.map(([x, y]) => [X(x), Y(y)]);
  p.poly(px, ramp, shade === undefined ? {} : { shade });
}
export function box(p: Pix, x: number, y: number, w: number, h: number, ramp: readonly number[]): void {
  p.box(X(x), Y(y + h), w, h, ramp);
}
export function fill(p: Pix, x: number, y: number, w: number, h: number, color: number): void {
  p.rect(X(x), Y(y + h), w, h, color);
}
export function ell(p: Pix, x: number, y: number, rx: number, ry: number, ramp: readonly number[]): void {
  p.ellipse(X(x), Y(y), rx, ry, ramp);
}
export function cap(p: Pix, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, ramp: readonly number[]): void {
  p.capsule(X(x0), Y(y0), X(x1), Y(y1), r0, r1, ramp);
}
export function lin(p: Pix, x0: number, y0: number, x1: number, y1: number, color: number): void {
  p.line(X(x0), Y(y0), X(x1), Y(y1), color);
}
export function dot(p: Pix, x: number, y: number, color: number): void {
  p.px(X(x), Y(y), color);
}
export function rivet(p: Pix, x: number, y: number, hi: number, lo: number): void {
  dot(p, x, y, hi);
  dot(p, x, y - 1, lo);
}
/** Clear alpha inside an ellipse (a real hole through the plate). */
export function hole(p: Pix, x: number, y: number, rx: number, ry: number): void {
  const px = X(x);
  const py = Y(y);
  for (let yy = Math.floor(py - ry) - 1; yy <= Math.ceil(py + ry) + 1; yy++) {
    for (let xx = Math.floor(px - rx) - 1; xx <= Math.ceil(px + rx) + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= p.w || yy >= p.h) continue;
      const nx = (xx + 0.5 - px) / rx;
      const ny = (yy + 0.5 - py) / ry;
      if (nx * nx + ny * ny <= 1) p.data[(yy * p.w + xx) * 4 + 3] = 0;
    }
  }
}
/** Torn hole with exposed glowing insides. */
export function breach(p: Pix, x: number, y: number, rx: number, ry: number): void {
  hole(p, x, y, rx, ry);
  ell(p, x, y, Math.max(1, rx - 0.7), Math.max(1, ry - 0.6), RAMPS.fire);
}
/**
 * Height (in the flame's own y-up units) of the top of `hull` in the column of x, centre-based like
 * poly(). A flame base set to this height sits on the body surface, not in the air above it.
 */
export function surfaceAt(hull: Pix, x: number): number {
  const col = Math.round(X(x));
  for (let row = 0; row < BOSS_FH; row++) {
    if (hull.get(col, row)[3] > 0) return BOSS_FH - row;
  }
  return 0;
}

export function flame(p: Pix, tx: number, ty: number, w0: number, h0: number): void {
  const w = w0 * 1.3;
  const h = h0 * 1.3;
  poly(p, [[tx - w, ty], [tx - w * 0.4, ty + h * 0.6], [tx, ty + h], [tx + w * 0.4, ty + h * 0.5], [tx + w, ty]], RAMPS.redGlow, 1);
  poly(p, [[tx - w * 0.6, ty], [tx, ty + h * 0.7], [tx + w * 0.6, ty]], RAMPS.fire, 2);
  poly(p, [[tx - w * 0.3, ty], [tx, ty + h * 0.4], [tx + w * 0.3, ty]], RAMPS.fire, 4);
}

/** Rising smoke: overlapping grey puffs (no holes, so it never reads as bats). */
export function puffs(p: Pix, cx: number, cy: number, f: number, seed: number): void {
  for (let i = 0; i < 4; i++) {
    const x = cx + ((i * 3 + seed) % 5 - 2) * 2.2;
    const y = cy + (f / 3) * 4 + i * 2.6;
    const r = 2.4 + i * 0.6 + ((seed + i) % 2) * 0.6;
    ell(p, x, y, r, r * 0.85, [OL, 0x30344e, 0x4c5470, 0x7a8294]);
    ell(p, x + 0.6, y + 0.8, r * 0.5, r * 0.4, [0x7a8294, 0xb0b8c4]);
  }
}
