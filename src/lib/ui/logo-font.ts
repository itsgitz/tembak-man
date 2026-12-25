import { Pix } from '../game/render/pixel/pix.js';

// Heavy 9x11 logo lettering, drawn as pen strokes (polylines) on a 9x11 grid.
// Each stroke is a pen of radius PEN, so diagonals stay solid. Presentation only.

export const LOGO_W = 9;
export const LOGO_H = 11;
const PEN = 1.05;

type Pt = [number, number];

// Cell coordinates: x 0..9, y 0..11. Pixel centres sit at (i + 0.5, j + 0.5).
const L = 1.4;
const R = 7.6;
const C = 4.5;
const T = 1.4;
const B = 9.6;
const MID = 5.5;

const STROKES: Record<string, Pt[][]> = {
  M: [[[L, B], [L, T], [C, 6.9], [R, T], [R, B]]],
  E: [[[R, T], [L, T], [L, B], [R, B]], [[L, MID], [R - 1, MID]]],
  T: [[[0.9, T], [8.1, T]], [[C, T], [C, B]]],
  A: [[[L, B], [C, T], [R, B]], [[2.7, 7.3], [6.3, 7.3]]],
  L: [[[L, T], [L, B], [R, B]]],
  S: [[[R, 2.6], [6.2, T], [2.8, T], [L, 3.5], [L, 4.4], [C, MID], [R, 6.6], [R, 8.0], [6.0, B], [2.8, B], [L, 8.4]]],
  U: [[[L, T], [L, 7.0], [2.6, B], [C, B], [6.4, B], [R, 7.0], [R, T]]],
  G: [[[R, 2.6], [6.4, T], [2.8, T], [L, 3.4], [L, 8.0], [2.8, B], [6.2, B], [R, 7.8], [R, 6.2], [C + 0.6, 6.2]]],
  P: [[[L, B], [L, T], [6.4, T], [R, 2.8], [R, 4.2], [6.4, MID], [L, MID]]],
  W: [[[0.9, T], [2.4, B], [C, 4.3], [6.6, B], [8.1, T]]],
  B: [[[L, B], [L, T], [6.2, T], [R, 3.0], [6.2, MID], [L, MID]], [[L, MID], [6.8, MID], [R, 7.4], [6.8, B], [L, B]]],
  K: [[[L, T], [L, B]], [[R, T], [L, 7.0]], [[3.6, 5.2], [R, B]]],
  N: [[[L, B], [L, T], [R, B], [R, T]]],
};

function distToSeg(px: number, py: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
  const ex = a[0] + t * dx - px;
  const ey = a[1] + t * dy - py;
  return Math.sqrt(ex * ex + ey * ey);
}

const cache = new Map<string, Pix>();

/** 9x11 ink mask for one letter (ink = opaque white). Unknown characters return a blank cell. */
export function logoGlyph(ch: string): Pix {
  const key = ch.toUpperCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const p = new Pix(LOGO_W, LOGO_H);
  for (const poly of STROKES[key] ?? []) {
    for (let y = 0; y < LOGO_H; y++) {
      for (let x = 0; x < LOGO_W; x++) {
        for (let s = 0; s < poly.length - 1; s++) {
          if (distToSeg(x + 0.5, y + 0.5, poly[s], poly[s + 1]) <= PEN) {
            p.px(x, y, 0xffffff);
            break;
          }
        }
      }
    }
  }
  cache.set(key, p);
  return p;
}

/** Letter advance in logo px at scale 1: glyph width plus a 2 px gap. A space is 5 px wide. */
const GAP = 2;
const SPACE_W = 5;

/** Width in px of a logo line at scale 1. */
export function logoWidth(text: string): number {
  let w = 0;
  for (const ch of text.toUpperCase()) w += ch === ' ' ? SPACE_W : LOGO_W + GAP;
  return Math.max(0, w - GAP);
}

/**
 * Gold-to-steel logo line: white top highlight, gold face, dark-brown extrusion down-right,
 * dark outline. Returns a Pix sized to the text plus a 2 px margin.
 */
export function buildLogo(text: string, scale: number): Pix {
  const lineW = logoWidth(text) * scale;
  const lineH = LOGO_H * scale;
  const m = 2 * scale; // margin for extrusion and outline
  const w = lineW + m * 2 + scale * 3;
  const h = lineH + m * 2 + scale * 3;
  const mask = new Pix(w, h);
  let cx = m;
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') {
      cx += SPACE_W * scale;
      continue;
    }
    const g = logoGlyph(ch);
    for (let y = 0; y < LOGO_H; y++) {
      for (let x = 0; x < LOGO_W; x++) {
        if (g.get(x, y)[3] === 0) continue;
        for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
          mask.px(cx + x * scale + sx, m + y * scale + sy, 0xffffff);
        }
      }
    }
    cx += (LOGO_W + GAP) * scale;
  }

  const out = new Pix(w, h);
  const depth = Math.max(2, scale);
  // extrusion: stacked copies down-right, darkest at the back
  for (let k = depth; k >= 1; k--) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (mask.get(x - k, y - k)[3]) out.px(x, y, k === depth ? 0x2a0e06 : 0x4a1c0a);
    }
  }
  // outline: a 1 px dark ring around the whole extruded shape
  const shape = new Pix(w, h);
  shape.blit(out, 0, 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (shape.get(x, y)[3] === 0 && (shape.get(x - 1, y)[3] || shape.get(x + 1, y)[3] || shape.get(x, y - 1)[3] || shape.get(x, y + 1)[3])) {
      out.px(x, y, 0x120812);
    }
  }
  // face: vertical gradient across the letter height
  const gold = [0xfff6b0, 0xffe060, 0xf0b030, 0xc87820, 0x8a4a18];
  const faceTop = m;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (mask.get(x, y)[3] === 0) continue;
    const t = (y - faceTop) / lineH;
    const idx = Math.max(0, Math.min(gold.length - 1, Math.floor(t * gold.length)));
    let c = gold[idx];
    if (y - faceTop < scale) c = 0xffffff; // top highlight line
    else if (t > 0.55 && t < 0.6) c = 0xd8e0ec; // steel band across the middle
    out.px(x, y, c);
  }
  return out;
}
