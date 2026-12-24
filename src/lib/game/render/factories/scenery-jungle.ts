// Jungle-only painters: dense broadleaf crowns, ragged canopy, carved temple, distant haze
// layers, light shafts and mist. Pure Pix, no three. Shares tile conventions with scenery-primitives.ts.

import { Pix, rng } from '../pixel/pix.js';
import type { Ramp } from '../pixel/pix.js';
import { TILE_W, wrapX, vine } from './scenery-primitives.js';

/**
 * Broadleaf tree whose trunk runs up into a dense crown. The crown is a dark filled core with
 * 40+ overlapping leaf clusters (lit top-right, dark underside) and a ragged edge of single leaves.
 * Visible branches leave the trunk under the crown. Flared roots at the base.
 */
export function denseTree(p: Pix, x: number, baseRow: number, crownY: number, crownW: number, crownH: number, lean: number, leaf: Ramp, wood: Ramp, seed: number): void {
  const r = rng(seed);
  const cx = x + lean;
  const cy = crownY;
  const bottom = cy + crownH / 2;
  // flared roots
  wrapX(x, 11, (c) => {
    p.poly([[c - 10, baseRow], [c + 10, baseRow], [c + 3, baseRow - 13], [c - 3, baseRow - 13]], wood, { shade: 1 });
  });
  // trunk up into the crown
  wrapX(x, 9, (c) => p.capsule(c, baseRow - 8, cx, bottom - 6, 5.0, 3.2, wood));
  // two or three visible branches
  const branches = 2 + Math.floor(r() * 2);
  for (let i = 0; i < branches; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tx = cx + side * crownW * (0.26 + r() * 0.14);
    const ty = cy + crownH * (0.12 + r() * 0.22);
    wrapX(cx, crownW / 2 + 4, (c) => p.capsule(c, bottom - 8, c + (tx - cx), ty, 2.6, 1.5, wood));
  }
  // dark filled core, then clusters
  const rx = crownW / 2;
  const ry = crownH / 2;
  wrapX(cx, rx + 6, (c) => {
    p.ellipse(c, cy, rx * 0.92, ry * 0.92, [leaf[0], leaf[0], leaf[1]]);
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2;
      const rr = Math.sqrt(r()) * 0.94;
      const dx = Math.cos(a) * rr * rx;
      const dy = Math.sin(a) * rr * ry;
      const rad = 3.5 + r() * 3;
      const ramp = dx > 0 && dy < 0 ? leaf.slice(2) : dy > 0 ? leaf.slice(0, 3) : leaf.slice(1);
      p.ellipse(c + dx, cy + dy, rad, rad * 0.8, ramp);
    }
    // lit tufts on the top-right shoulder
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI / 2 + r() * (Math.PI / 2);
      const rr = 0.55 + r() * 0.4;
      p.ellipse(c + Math.cos(a) * rr * rx, cy + Math.sin(a) * rr * ry, 2 + r() * 1.5, 1.6, leaf.slice(3));
    }
    // ragged edge: single leaf pixels outside the crown outline
    for (let i = 0; i < 80; i++) {
      const a = r() * Math.PI * 2;
      const rr = 0.92 + r() * 0.2;
      const px = Math.round(c + Math.cos(a) * rr * rx);
      const py = Math.round(cy + Math.sin(a) * rr * ry);
      const lit = Math.sin(a) < 0 ? leaf[4] : leaf[2];
      p.px(px, py, lit);
      if (r() < 0.4) p.px(px + (r() < 0.5 ? 1 : -1), py, leaf[1]);
    }
  });
  // hanging vines from the crown underside only
  for (let i = 0; i < 4; i++) {
    const vx = cx + (r() - 0.5) * crownW * 0.7;
    vine(p, Math.round(vx), Math.round(bottom - 6 + r() * 4), 6 + Math.floor(r() * 16), leaf, seed * 17 + i);
  }
}

/**
 * Ragged canopy band: a crest of single leaf pixels over a body that gets darker with depth.
 * wave(x) gives the crest row for each column.
 */
export function raggedCanopy(p: Pix, baseRow: number, wave: (x: number) => number, leaf: Ramp, seed: number): void {
  const r = rng(seed);
  for (let x = 0; x < TILE_W; x++) {
    const top = wave(x);
    for (let y = Math.floor(top) - 4; y < baseRow; y++) {
      const d = y - top;
      if (d < 0) {
        if (r() < 0.3) p.px(x, y, leaf[4]);
        continue;
      }
      const base = d < 3 ? 4 : d < 9 ? 3 : d < 22 ? 2 : 1;
      const idx = Math.max(0, base - (r() < 0.28 ? 1 : 0));
      p.px(x, y, leaf[idx]);
    }
  }
}

/** Carved stone temple: staggered block courses, joints, cracks, moss, stairs and a stone face. */
export function carvedTemple(p: Pix, cx: number, baseRow: number, w: number, h: number, stone: Ramp, moss: Ramp, seed: number): void {
  const r = rng(seed);
  const dark = stone[0];
  wrapX(cx, w / 2 + 6, (x0) => {
    const tiers = 3;
    for (let t = 0; t < tiers; t++) {
      const inset = t * 6;
      const tw = w - inset * 2;
      const th = Math.round(h / tiers);
      const top = Math.round(baseRow - (t + 1) * (h / tiers));
      const left = Math.round(x0 - tw / 2);
      for (let by = top; by < top + th; by += 8) {
        const course = Math.floor((by - top) / 8);
        let bx = left - (course % 2) * 7;
        while (bx < left + tw) {
          const bw = 13 + Math.floor(r() * 5);
          const x1 = Math.max(left, bx);
          const x2 = Math.min(left + tw, bx + bw);
          const bh = Math.min(8, top + th - by);
          if (x2 > x1 && bh > 0) {
            p.rect(x1, by, x2 - x1, bh, stone[1 + Math.floor(r() * 3)]);
            p.rect(x1, by, x2 - x1, 1, stone[4]); // lit top edge
            p.rect(x1, by + bh - 1, x2 - x1, 1, dark); // joint below
            p.rect(x2 - 1, by, 1, bh, dark); // joint right
          }
          bx += bw;
        }
      }
      // cracks running down through a few courses
      for (let i = 0; i < 2; i++) {
        let cxp = left + r() * tw;
        let cyp = top + 2;
        for (let s = 0; s < 9; s++) {
          p.px(Math.round(cxp), Math.round(cyp), dark);
          cxp += r() < 0.5 ? -1 : 1;
          cyp += 1;
        }
      }
      // moss in the joints of the top course and at random blocks
      for (let i = 0; i < 18; i++) {
        const mx = left + r() * tw;
        const my = top + (r() < 0.6 ? 0 : 4 + r() * (th - 6));
        p.ellipse(mx, my, 1.8 + r() * 1.6, 1.3, moss, { dither: false });
      }
    }
    // doorway with a dark arch
    p.rect(Math.round(x0 - 5), baseRow - 14, 10, 14, dark);
    p.rect(Math.round(x0 - 4), baseRow - 15, 8, 1, dark);
    p.rect(Math.round(x0 - 4), baseRow - 13, 8, 13, 0x1a1420);
    // stairs: four steps down to the ground, widening outward
    for (let s = 0; s < 4; s++) {
      const sw = 22 + s * 8;
      p.rect(Math.round(x0 - sw / 2), baseRow - 3 + s, sw, 1, stone[s % 2 === 0 ? 3 : 2]);
      p.rect(Math.round(x0 - sw / 2), baseRow - 2 + s, sw, 1, dark);
    }
    // carved stone face on the top tier
    const fy = Math.round(baseRow - h + 6);
    p.rect(Math.round(x0 - 7), fy - 1, 14, 1, stone[4]);
    p.rect(Math.round(x0 - 6), fy, 3, 2, dark);
    p.rect(Math.round(x0 + 3), fy, 3, 2, dark);
    p.px(Math.round(x0), fy + 2, dark);
    p.rect(Math.round(x0 - 3), fy + 6, 6, 1, dark);
    p.px(Math.round(x0 - 4), fy + 5, dark);
    p.px(Math.round(x0 + 4), fy + 5, dark);
  });
}

/**
 * Distant silhouettes: thin trunks and soft irregular crowns (clusters of lit discs) in closer
 * teal tones. Low contrast by design, so actors stay the darkest thing in view.
 */
export function distantForest(p: Pix, seed: number, density: number, ramp: Ramp, baseRow: number, crown: Ramp | null): void {
  const r = rng(seed);
  const n = Math.round(density);
  for (let i = 0; i < n; i++) {
    const x = r() * TILE_W;
    // trunks stop inside the canopy band, so crowns merge into it instead of floating over the sky
    const h = 34 + r() * 50;
    const lean = (r() - 0.5) * 10;
    const cy = baseRow - h;
    const rad = 8 + r() * 7;
    // trunks only on the plane that has crowns: the nearer plane is undergrowth, mist and shafts
    if (crown) {
      wrapX(x, 14, (c) => p.capsule(c, baseRow, c + lean, cy, 2.2, 1.4, crown.slice(0, 2)));
      wrapX(x + lean, rad * 1.6, (c) => {
        for (let j = 0; j < 7; j++) {
          const ox = (r() - 0.5) * rad * 1.5;
          const oy = (r() - 0.5) * rad * 0.7;
          const br = rad * (0.4 + r() * 0.3);
          p.ellipse(c + ox, cy + oy, br * 1.25, br * 0.7, crown);
        }
      });
    }
  }
  for (let i = 0; i < n * 2; i++) {
    const x = r() * TILE_W;
    wrapX(x, 14, (c) => p.ellipse(c, baseRow - 2, 7 + r() * 5, 4 + r() * 2, ramp.slice(0, 3)));
  }
}

/** Faint diagonal light shafts from the top of the sky, dithered so they stay subtle. */
export function lightShafts(p: Pix, seed: number, count: number, color: number, maxRow: number): void {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x0 = r() * TILE_W;
    const width = 10 + Math.floor(r() * 12);
    const slope = 0.42 + r() * 0.2;
    for (let y = 0; y < maxRow; y++) {
      const xl = Math.round(x0 + y * slope);
      for (let w = 0; w < width; w++) {
        if ((w + y) % 3 === 0) p.px(xl + w, y, color, 40);
      }
    }
  }
}

/** Ground mist: dithered pale fog that thickens toward the ground line. */
export function mist(p: Pix, fromRow: number, toRow: number, color: number, maxAlpha: number, seed: number): void {
  const r = rng(seed);
  for (let y = fromRow; y < toRow; y++) {
    const t = (y - fromRow) / Math.max(1, toRow - fromRow);
    const a = Math.round(maxAlpha * t * t);
    for (let x = 0; x < TILE_W; x++) {
      if (((x + y) & 1) === 0 && r() < 0.45 + t * 0.5) p.px(x, y, color, a);
    }
  }
}
