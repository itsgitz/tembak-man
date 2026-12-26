// Snow-stage scenery: night mountain base. Pure Pix, no three.
// Follows the scenery-layers tile conventions: TILE_W x TILE_H, world y -4..14.

import { Pix, rng } from '../pixel/pix.js';
import type { Ramp } from '../pixel/pix.js';
import {
  TILE_W, TILE_H, GROUND_ROW, rowOf, wrapX, periodic, mixColor, paintSky, smokeBank, mountains, barrel,
  type Peak,
} from './scenery-primitives.js';

export const SNOW_W = 768;
export const SNOW_H = 240;

// Light comes from the upper left: lit faces are left/top, shade is right/bottom.
const S = {
  skyStops: [
    [0, 0x080e2a], [0.28, 0x142048], [0.55, 0x253a66], [0.78, 0x3e5a86], [1, 0x6c88aa],
  ] as [number, number][],
  cloud: [0x263858, 0x334a6e, 0x42608a, 0x5878a0, 0x7494b8] as Ramp,
  farBack: [0x22355a, 0x314c74, 0x4a6a94, 0x6e90b6, 0x9cbbd8] as Ramp,
  far: [0x26365a, 0x3a5580, 0x5c7fa8, 0x94b4d2, 0xd4e6f6] as Ramp,
  bandBody: [0x3a567e, 0x44628a, 0x506e96, 0x5e7ea4, 0x6e8eb2] as Ramp,
  bandPine: [0x263c5a, 0x304a6a, 0x3c5a7e, 0x4c6c90, 0x6082a6] as Ramp,
  bandSnow: [0x6486aa, 0x7e9ec2, 0x9cBADE, 0xbcd4ec] as Ramp,
  metal: [0x283850, 0x3a4e68, 0x506884, 0x6c86a2, 0x8ea8c0] as Ramp,
  metalDark: [0x1c2a3e, 0x2a3c52, 0x3c526c, 0x526a86, 0x6e88a2] as Ramp,
  wood: [0x1e1c2a, 0x302a36, 0x483a42, 0x64504e, 0x84685c] as Ramp,
  snow: [0x5a7898, 0x7c9cbe, 0xa2c0de, 0xc6def2, 0xe4f2ff] as Ramp,
  snowDim: [0x405a7a, 0x5c7a9a, 0x7c9abc, 0x9cbade, 0xc0d8ee] as Ramp,
  warm: [0xa8642a, 0xd48a3c, 0xf0b45c, 0xffd082, 0xffe6ac] as Ramp,
  near: [0x20303e, 0x2c4254, 0x3a546a, 0x4c6a80, 0x648298] as Ramp,
  nearPine: [0x162636, 0x20364a, 0x2c485c, 0x3c5c70, 0x507488] as Ramp,
  bag: [0x263244, 0x36465a, 0x4a5e72, 0x647a8e, 0x8298aa] as Ramp,
  barrel: [0x24303e, 0x344658, 0x4a6076, 0x668096, 0x869eb2] as Ramp,
  fg: [0x080e1a, 0x101a2a, 0x18263c, 0x24364c] as Ramp,
  fgSnow: [0x405a7a, 0x5e7c9c, 0x7e9ebe, 0xa0bede] as Ramp,
  ice: [0x527a9c, 0x76a0c0, 0x9cc2dc, 0xc0dcee] as Ramp,
};

function readHex(p: Pix, x: number, y: number): number {
  const [r, g, b] = p.get(x, y);
  return (r << 16) | (g << 8) | b;
}

// ---------- sky ----------

export function snowSky(): Pix {
  const pal: number[] = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let k = 0;
    while (k < S.skyStops.length - 2 && t > S.skyStops[k + 1][0]) k++;
    const [t0, c0] = S.skyStops[k];
    const [t1, c1] = S.skyStops[k + 1];
    const u = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
    pal.push(mixColor(c0, c1, Math.max(0, Math.min(1, u))));
  }
  const moonX = 472; // clear of the HUD panels on every screen width
  const moonY = 50;
  const sky = paintSky(SNOW_W, SNOW_H, pal, (x, y) => {
    const t = y / (SNOW_H - 1);
    const d = Math.hypot(x - moonX, (y - moonY) * 1.05);
    const glow = 3.2 * Math.exp(-d / 120);
    return t * (pal.length - 1) + glow;
  });

  // soft green aurora curtains in the upper sky, dithered and low contrast
  const r = rng(501);
  for (let band = 0; band < 3; band++) {
    const baseRow = 24 + band * 20;
    const phase = band * 1.9 + 0.5;
    const color = band === 1 ? 0x56b89a : 0x3f9a84;
    for (let x = 0; x < SNOW_W; x++) {
      const u = (x / SNOW_W) * Math.PI * 2;
      const top = baseRow + Math.round(Math.sin(u * 2 + phase) * 9 + Math.sin(u * 5 + band) * 3);
      const height = 22 + Math.round(Math.sin(u * 3 + phase * 1.7) * 8);
      for (let y = top; y < top + height && y < SNOW_H; y++) {
        const t = (y - top) / height;
        const wave = 0.5 + 0.5 * Math.sin(u * 7 + t * 5 + phase);
        const strength = (0.10 + 0.16 * wave) * Math.sin(Math.PI * t);
        if (strength <= 0.015) continue;
        // ordered dither keeps the curtain soft in pixel art
        if (((x + y * 2) & 1) === 0 && strength < 0.12) continue;
        const base = readHex(sky, x, y);
        sky.px(x, y, mixColor(base, color, Math.min(0.34, strength)));
      }
    }
  }

  // stars
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(r() * SNOW_W);
    const y = Math.floor(r() * (SNOW_H * 0.72));
    if (Math.hypot(x - moonX, y - moonY) < 32) continue;
    const b = r();
    const c = b > 0.85 ? 0xe6f0ff : b > 0.5 ? 0xc2d6f2 : 0x9cb8dc;
    const a = Math.floor(150 + r() * 100);
    sky.px(x, y, c, a);
    if (b > 0.9) {
      sky.px(x - 1, y, 0xb4ccf0, 130);
      sky.px(x + 1, y, 0xb4ccf0, 130);
      sky.px(x, y - 1, 0xb4ccf0, 130);
      sky.px(x, y + 1, 0xb4ccf0, 130);
    }
  }

  // moon halo and pale disc
  const halo = [0x3e567e, 0x4c6a94, 0x5e80aa];
  for (let rad = 34; rad >= 20; rad -= 3) {
    const col = halo[Math.min(halo.length - 1, Math.floor((rad - 20) / 5))];
    for (let y = moonY - rad; y <= moonY + rad; y++) {
      for (let x = moonX - rad; x <= moonX + rad; x++) {
        if (x < 0 || y < 0 || x >= SNOW_W || y >= SNOW_H) continue;
        const d = Math.hypot(x - moonX, y - moonY);
        if (d > rad) continue;
        if (((x + y) & 1) === 1 && rad % 2 === 0) continue;
        const base = readHex(sky, x, y);
        sky.px(x, y, mixColor(base, col, 0.34 - (rad - 20) * 0.01));
      }
    }
  }
  const moonRamp = [0x8aa4c4, 0xaec6dc, 0xcae0f0, 0xdcecf8, 0xeef8ff];
  for (let y = moonY - 19; y <= moonY + 19; y++) {
    for (let x = moonX - 19; x <= moonX + 19; x++) {
      const dx = (x - moonX) / 19;
      const dy = (y - moonY) / 19;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const lit = Math.max(0, Math.min(1, 0.55 - dx * 0.25 - dy * 0.2 + nz * 0.25));
      const idx = Math.max(0, Math.min(4, Math.floor(lit * 5)));
      let c = moonRamp[idx];
      // faint craters
      if (Math.hypot(x - (moonX - 6), y - (moonY - 4)) < 4 || Math.hypot(x - (moonX + 5), y - (moonY + 6)) < 3) {
        c = mixColor(c, 0x92acc8, 0.45);
      }
      sky.px(x, y, c);
    }
  }
  return sky;
}

// ---------- clouds ----------

export function snowClouds(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  // thin, flat high cloud banks that blend into the night sky
  smokeBank(p, 116, rowOf(11.8), 118, 12, S.cloud, 511);
  smokeBank(p, 342, rowOf(12.2), 96, 10, S.cloud, 512);
  p.tint(0x24385e, 0.55);
  return p;
}

// ---------- far peaks ----------

export function snowFar(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = rowOf(-4);
  const back = new Pix(TILE_W, TILE_H);
  const backPeaks: Peak[] = [
    { x: 96, h: 116, w: 190 },
    { x: 260, h: 138, w: 200 },
    { x: 404, h: 112, w: 170 },
  ];
  mountains(back, base, backPeaks, S.farBack, 7);
  back.tint(0x2a4066, 0.38);
  p.blit(back, 0, 0);

  const front = new Pix(TILE_W, TILE_H);
  const peaks: Peak[] = [
    { x: 22, h: 174, w: 132 },
    { x: 146, h: 198, w: 142 },
    { x: 278, h: 184, w: 130 },
    { x: 404, h: 156, w: 124 },
  ];
  mountains(front, base, peaks, S.far, 3);
  // crisp snow shelves on the lit (left) flanks, dither-free near the crests
  const r = rng(521);
  for (const pk of peaks) {
    const top = Math.round(base - pk.h);
    for (let i = 0; i < 8; i++) {
      const y = top + 10 + Math.floor(r() * (pk.h * 0.42));
      const x0 = Math.round(pk.x - pk.w * (0.06 + r() * 0.18));
      const len = 4 + Math.floor(r() * 9);
      for (let k = 0; k < len; k++) {
        const xx = x0 + k;
        if (xx >= 0 && xx < TILE_W) front.px(xx, y, S.far[4]);
      }
    }
  }
  front.tint(0x2c446c, 0.1);
  p.blit(front, 0, 0);
  return p;
}

// ---------- band: snow-covered pine ridge and calm blue haze ----------

/** Wrapped pine tree: layered triangular tiers with snow on the lit upper-left edges. */
function drawPine(
  p: Pix, x: number, baseRow: number, h: number,
  pine: Ramp, snow: Ramp, seed: number,
): void {
  const r = rng(seed);
  const tiers = 4;
  const halfW = Math.max(4, Math.round(h * 0.32));
  // trunk
  wrapX(x, 3, (cx) => {
    for (let y = baseRow - Math.round(h * 0.18); y < baseRow; y++) {
      p.px(cx - 1, y, pine[0]);
      p.px(cx, y, pine[1]);
    }
  });
  for (let t = 0; t < tiers; t++) {
    const frac = t / (tiers - 1);
    const tierBase = Math.round(baseRow - h * (0.1 + frac * 0.72));
    const tierTop = Math.round(tierBase - h * (0.3 - frac * 0.06));
    const tw = Math.round(halfW * (0.32 + frac * 0.68));
    for (let y = tierTop; y <= tierBase; y++) {
      const k = (y - tierTop) / Math.max(1, tierBase - tierTop);
      const span = Math.max(1, Math.round(tw * k));
      wrapX(x, span + 2, (cx) => {
        for (let dx = -span; dx <= span; dx++) {
          const side = dx / Math.max(1, span);
          let idx = side < -0.15 ? 2 : side < 0.35 ? 1 : 0;
          if (y === tierBase) idx = 0;
          p.px(cx + dx, y, pine[idx]);
        }
        // snow on the upper-left shoulder of each tier: a thin, broken cap only
        const fromTop = y - tierTop;
        if (fromTop < 2 || (fromTop === 2 && (x + t) % 3 === 0)) {
          for (let dx = -span; dx <= 0; dx++) {
            const side = dx / Math.max(1, span);
            if (side > 0.1) continue;
            if (fromTop === 1 && (dx + y + t) % 4 !== 0) continue;
            const sIdx = side < -0.35 ? 2 : side < -0.1 ? 1 : 0;
            p.px(cx + dx, y, snow[Math.min(snow.length - 1, sIdx)]);
          }
        }
      });
    }
    if (r() < 0.7) {
      const sx = Math.round(x - halfW * 0.22 * (0.4 + frac));
      const sy = tierBase + 1;
      wrapX(sx, 2, (cx) => p.px(cx, sy, snow[2]));
    }
  }
  // bright tip
  const tipY = Math.round(baseRow - h);
  wrapX(x, 2, (cx) => {
    p.px(cx, tipY, snow[3]);
    p.px(cx - 1, tipY + 1, snow[2]);
  });
}

export function snowBand(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const r = rng(531);
  const body = S.bandBody;
  // distant ridge body: wavy crest, calm medium-light blue gradient with broad smooth bands
  const crestAt = (x: number) => Math.round(rowOf(5.7) + periodic(x, 61) * 5 + Math.sin((x / TILE_W) * Math.PI * 4) * 3);
  const bandEdges = [0, 0.22, 0.44, 0.66, 0.85];
  for (let x = 0; x < TILE_W; x++) {
    const top = crestAt(x);
    for (let y = Math.max(0, top); y < TILE_H; y++) {
      const t = Math.min(0.9999, (y - top) / Math.max(1, TILE_H - top));
      let idx = 0;
      for (let k = 0; k < bandEdges.length; k++) if (t >= bandEdges[k]) idx = k;
      // 2x2 ordered dither only right at the band boundary
      const nextEdge = idx < bandEdges.length - 1 ? bandEdges[idx + 1] : 1;
      const prevEdge = bandEdges[idx];
      const nearEdge = Math.min(t - prevEdge, nextEdge - t) < 0.045;
      if (nearEdge) {
        const bayer = ((x & 1) === 0 ? 0.25 : 0.75) + ((y & 1) === 0 ? 0.1 : 0.4);
        if (t > prevEdge + (nextEdge - prevEdge) * (bayer - 0.2)) idx = Math.min(body.length - 1, idx + 1);
      }
      p.px(x, y, body[Math.min(body.length - 1, idx)]);
    }
  }
  // soft aurora-green sheen on the upper part of the ridge, very low contrast
  for (let x = 0; x < TILE_W; x++) {
    const top = crestAt(x);
    for (let y = Math.max(0, top); y < top + 22; y++) {
      if (((x + y) & 1) === 0 && y < top + 14) continue;
      p.px(x, y, mixColor(body[0], 0x4a7a90, 0.25));
    }
  }
  // row of distant snow-covered pines along the crest, kept low and low contrast
  const count = 20;
  for (let i = 0; i < count; i++) {
    const x = (i / count) * TILE_W + (r() - 0.5) * 14;
    const crest = crestAt(Math.round(x));
    const h = 20 + Math.floor(r() * 18);
    drawPine(p, Math.round(x), crest + 9, h, S.bandPine, S.bandSnow, 540 + i);
  }
  // a few larger pines that sit above the calm actor band
  drawPine(p, 58, rowOf(4.9), 44, S.bandPine, S.bandSnow, 580);
  drawPine(p, 236, rowOf(4.7), 48, S.bandPine, S.bandSnow, 581);
  drawPine(p, 396, rowOf(5.0), 42, S.bandPine, S.bandSnow, 582);
  p.tint(0x4a6a96, 0.24);
  return p;
}

// ---------- mid: base buildings ----------

function drawNissenHut(p: Pix, cx: number, baseRow: number, w: number, h: number, seed: number): void {
  const r = rng(seed);
  const left = Math.round(cx - w / 2);
  const right = left + w;
  wrapX(cx, w / 2 + 4, (x0) => {
    const l = Math.round(x0 - w / 2);
    const rr = l + w;
    // arch profile: gentle half-round roof with rounded ends
    const topAt = (x: number): number => {
      const t = (x - l) / Math.max(1, w - 1);
      const arch = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.55);
      return Math.round(baseRow - h * (0.42 + 0.58 * arch));
    };
    for (let x = l; x < rr; x++) {
      const top = topAt(x);
      const t = (x - l) / Math.max(1, w - 1);
      // metal body shading: lit on the left, darker toward the right and the foot
      const lit = 0.55 - t * 0.45;
      for (let y = top; y < baseRow; y++) {
        const dy = (y - top) / Math.max(1, baseRow - top);
        let idx = Math.round(lit * 3.2 + (1 - dy) * 1.1);
        idx = Math.max(0, Math.min(4, idx));
        let c = S.metal[idx];
        // vertical ribs
        if (((x - l) % 9) === 0) c = S.metal[Math.max(0, idx - 1)];
        if (dy > 0.82) c = mixColor(c, S.metalDark[0], (dy - 0.82) / 0.18 * 0.7);
        p.px(x, y, c);
      }
      // snow cap on the roof: thick on the left/top, thin on the right
      const cap = Math.max(2, Math.round((h * 0.18) * (1.15 - t * 0.55)));
      for (let k = 0; k < cap; k++) {
        const y = top + k;
        let sIdx = k === 0 ? 4 : k === 1 ? 3 : k < cap - 1 ? 2 : 1;
        if (t > 0.8 && k > 0) sIdx = Math.max(0, sIdx - 1);
        p.px(x, y, S.snow[sIdx]);
      }
      // snow lip shadow under the cap
      p.px(x, top + cap, mixColor(S.metal[1], S.snow[0], 0.45));
    }
    // dark rounded end wall at the right side, with a lit window
    const endW = Math.min(12, Math.max(6, Math.round(w * 0.12)));
    for (let x = rr - endW; x < rr; x++) {
      const top = topAt(x);
      for (let y = top + 3; y < baseRow; y++) {
        p.px(x, y, S.metalDark[Math.max(0, Math.min(3, Math.floor((x - (rr - endW)) / endW * 3)))]);
      }
    }
    // side windows: warm, small, above the calm ground band where possible
    const winRows = Math.max(1, Math.floor(w / 44));
    for (let i = 0; i < winRows; i++) {
      const wx = l + Math.round(w * (0.2 + i * 0.34));
      const top = topAt(wx);
      const wy = Math.min(baseRow - 9, Math.max(top + 7, rowOf(2.5)));
      // window frame and panes
      p.rect(wx - 1, wy - 1, 9, 8, S.metalDark[0]);
      p.rect(wx, wy, 7, 6, S.warm[2]);
      p.rect(wx, wy, 3, 3, S.warm[4]);
      p.rect(wx + 3, wy + 3, 4, 3, S.warm[1]);
      p.px(wx + 3, wy, S.metalDark[1]);
      p.px(wx + 3, wy + 1, S.metalDark[1]);
      p.rect(wx, wy + 2, 7, 1, S.metalDark[1]);
    }
    // snow drift banked against the foot
    for (let x = l - 3; x < rr + 3; x++) {
      const k = 3 + Math.round(periodic(x, seed % 17 + 3) * 2);
      for (let y = baseRow - Math.max(0, k); y < baseRow + 1; y++) {
        if (y >= 0 && y < TILE_H) p.px(x, y, S.snow[y === baseRow ? 1 : 2]);
      }
    }
    void r;
  });
}

function drawWatchtower(p: Pix, cx: number, baseRow: number, h: number): void {
  const w = 26;
  const top = baseRow - h;
  const cabTop = top;
  const cabH = 22;
  const cabBase = top + cabH;
  wrapX(cx, w / 2 + 6, (x0) => {
    const l = Math.round(x0 - w / 2);
    const r = l + w;
    // four legs (two shown) with cross braces
    for (let y = cabBase; y < baseRow; y++) {
      const spread = Math.round(((y - cabBase) / Math.max(1, baseRow - cabBase)) * 5);
      p.px(l - spread, y, S.wood[1]);
      p.px(l - spread + 1, y, S.wood[2]);
      p.px(r + spread - 1, y, S.wood[0]);
      p.px(r + spread - 2, y, S.wood[1]);
    }
    for (let y = cabBase + 4; y < baseRow - 4; y += 12) {
      p.line(l - 2, y, r + 2, Math.min(baseRow, y + 9), S.wood[1]);
      p.line(r + 2, y, l - 2, Math.min(baseRow, y + 9), S.wood[0]);
    }
    // platform under the cabin
    p.rect(l - 5, cabBase - 1, w + 10, 3, S.wood[2]);
    p.rect(l - 5, cabBase - 1, w + 10, 1, S.snow[2]);
    // cabin body
    p.rect(l + 1, cabTop + 5, w - 2, cabH - 4, S.metalDark[1]);
    for (let y = cabTop + 6; y < cabBase - 1; y++) {
      p.px(l + 2, y, S.metalDark[2]);
      p.px(r - 3, y, S.metalDark[0]);
    }
    // warm window on the left face
    p.rect(l + 5, cabTop + 10, 7, 6, S.metalDark[0]);
    p.rect(l + 6, cabTop + 11, 5, 4, S.warm[3]);
    p.px(l + 8, cabTop + 11, S.metalDark[1]);
    // roof with a thick snow cap
    p.poly([[l - 4, cabTop + 6], [x0, cabTop], [r + 4, cabTop + 6]], S.metalDark, { shade: 2 });
    p.poly([[l - 5, cabTop + 6], [x0, cabTop - 1], [r + 5, cabTop + 6], [x0, cabTop + 3]], S.snow, { shade: 3 });
    p.poly([[l - 5, cabTop + 6], [x0, cabTop + 3], [r + 5, cabTop + 6], [r + 3, cabTop + 8], [l - 3, cabTop + 8]], S.snow, { shade: 1 });
    // antenna and tiny red lamp
    p.line(x0, cabTop, x0, cabTop - 10, S.metal[1]);
    p.px(x0, cabTop - 11, 0xe25a4a);
    p.px(x0 - 1, cabTop - 10, 0xa83a36, 140);
  });
}

function drawRadarTower(p: Pix, cx: number, baseRow: number, h: number): void {
  const w = 24;
  const top = baseRow - h;
  wrapX(cx, 30, (x0) => {
    const l = Math.round(x0 - w / 2);
    const r = l + w;
    // tapered lattice legs
    for (let y = top; y < baseRow; y++) {
      const t = (y - top) / Math.max(1, baseRow - top);
      const half = Math.round(w / 2 * (0.55 + 0.45 * t));
      p.px(x0 - half, y, S.metal[2]);
      p.px(x0 - half + 1, y, S.metal[1]);
      p.px(x0 + half, y, S.metal[0]);
      p.px(x0 + half - 1, y, S.metal[1]);
    }
    for (let y = top + 6; y < baseRow; y += 12) {
      const t = (y - top) / Math.max(1, baseRow - top);
      const half = Math.round(w / 2 * (0.55 + 0.45 * t));
      p.line(x0 - half, y, x0 + half, y + 6, S.metal[1]);
      p.line(x0 + half, y, x0 - half, y + 6, S.metal[0]);
      p.rect(x0 - half, y, half * 2, 1, S.metal[2]);
    }
    // snow cap on the mast head
    p.rect(l + 4, top, w - 8, 3, S.metalDark[1]);
    p.rect(l + 3, top - 2, w - 6, 3, S.snow[3]);
    p.rect(l + 3, top - 2, w - 6, 1, S.snow[4]);
    // support strut and tilted radar dish
    const dx = x0 + 4;
    const dy = top - 16;
    p.line(dx, top, dx - 2, dy + 4, S.metal[1]);
    p.line(dx + 1, top, dx - 1, dy + 4, S.metal[2]);
    const dish = new Pix(44, 30);
    for (let y = 0; y < dish.h; y++) {
      for (let x = 0; x < dish.w; x++) {
        // tilted oval dish: wider than tall, leaning up-right
        const ux = (x - 22) / 20;
        const uy = (y - 15) / 11;
        const rot = ux * 0.82 + uy * 0.57;
        const other = -ux * 0.57 + uy * 0.82;
        const d = rot * rot + other * other;
        if (d > 1) continue;
        // concave inner face dark blue on the right, bright lit rim on the upper-left
        let c: number;
        if (d > 0.78) c = rot < 0.05 ? S.metal[4] : S.metal[1];
        else if (rot < -0.45) c = S.metal[3];
        else if (rot < 0.05) c = S.metal[2];
        else c = S.metalDark[1];
        if (d > 0.74 && other < -0.25 && (x + y) % 2 === 0) c = S.snow[3];
        if (rot > 0.35 && d < 0.7) c = S.metalDark[0];
        dish.px(x, y, c);
      }
    }
    p.blit(dish, dx - 30, dy - 16);
    // feed horn across the dish mouth
    p.line(dx + 2, dy - 2, dx + 14, dy - 7, S.metal[3]);
    p.px(dx + 14, dy - 7, S.snow[4]);
    // snow drift at the foot
    for (let x = l - 3; x < r + 4; x++) {
      for (let y = baseRow - 2; y < baseRow + 1; y++) p.px(x, y, S.snow[y === baseRow ? 1 : 2]);
    }
  });
}

export function snowMid(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW;
  // distant ridge line under the buildings stays calm
  drawNissenHut(p, 74, base, 88, 44, 610);
  drawWatchtower(p, 168, base, 72);
  drawNissenHut(p, 268, base, 108, 50, 611);
  drawRadarTower(p, 386, base, 84);
  // a low fuel shed between the huts, mostly in the calm band
  drawNissenHut(p, 334, base, 42, 30, 612);
  p.tint(0x5878a4, 0.14);
  return p;
}

/** Translucent calm blue haze over the world y 1..5 actor backdrop. */
export function snowHaze(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const r = rng(621);
  const topRow = rowOf(5.4);
  const bottomRow = rowOf(0.2);
  for (let y = topRow; y < bottomRow; y++) {
    const t = (y - topRow) / (bottomRow - topRow);
    const alpha = Math.round(Math.sin(Math.min(1, t * 1.15) * Math.PI / 2) * 82);
    for (let x = 0; x < TILE_W; x++) {
      if (((x + y) & 1) === 0 && r() < 0.35) continue;
      p.px(x, y, 0x7a9ac0, alpha);
    }
  }
  return p;
}

// ---------- near: drifts, sandbags, barrels, pines ----------

function snowDrift(p: Pix, cx: number, baseRow: number, rx: number, ry: number, seed: number): void {
  wrapX(cx, rx + 2, (x0) => {
    p.ellipse(x0, baseRow - 1, rx, ry, S.near.map((_, i) => S.snow[i]), { dither: true });
    // soft upper-left rim
    for (let k = 0; k < rx * 0.7; k++) {
      const x = Math.round(x0 - rx * 0.58 + k);
      const y = Math.round(baseRow - 1 - ry * 0.68 * Math.sin(Math.PI * (k / Math.max(1, rx * 0.7))));
      p.px(x, y, k % 3 === 0 ? S.snow[4] : S.snow[3]);
    }
    void seed;
  });
}

function sandbags(p: Pix, cx: number, baseRow: number, rows: number): void {
  const bw = 12;
  const bh = 5;
  wrapX(cx, 30, (x0) => {
    for (let row = 0; row < rows; row++) {
      const n = row % 2 === 0 ? 4 : 3;
      const offset = row % 2 === 0 ? -18 : -12;
      for (let i = 0; i < n; i++) {
        const bx = Math.round(x0 + offset + i * (bw + 1));
        const by = baseRow - (row + 1) * bh;
        // rounded bag
        p.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2 + 0.6, S.bag, { dither: true });
        p.rect(bx + 2, by + 1, bw - 4, 1, S.bag[4]);
        p.px(bx, by + bh / 2, S.bag[0]);
        // snow on the top row
        if (row === rows - 1) {
          p.rect(bx + 1, by - 1, bw - 3, 2, S.snow[3]);
          p.rect(bx + 1, by - 1, bw - 5, 1, S.snow[4]);
        }
      }
    }
  });
}

function nearPine(p: Pix, cx: number, baseRow: number, h: number, seed: number): void {
  drawPine(p, cx, baseRow, h, S.nearPine, S.snow, seed);
}

export function snowNear(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const base = GROUND_ROW + 2;
  const r = rng(631);
  // below the ground line the view shows only through a pit: it falls away into the dark, so a pit
  // never looks like a lower floor
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = GROUND_ROW + 1; y < TILE_H; y++) {
    const depth = Math.min(1, (y - GROUND_ROW) / 26) * 5;
    for (let x = 0; x < TILE_W; x++) {
      const step = Math.min(5, Math.floor(depth + bayer[(y & 3) * 4 + (x & 3)] / 16));
      p.px(x, y, 0x060a1c, 90 + step * 33);
    }
  }
  // snow drifts along the ground line
  const drifts = [18, 92, 144, 214, 286, 356, 428];
  for (let i = 0; i < drifts.length; i++) {
    snowDrift(p, drifts[i], base, 17 + Math.floor(r() * 9), 5 + Math.floor(r() * 2), 640 + i);
  }
  // small pines
  nearPine(p, 48, base, 34, 651);
  nearPine(p, 128, base, 26, 652);
  nearPine(p, 250, base, 36, 653);
  nearPine(p, 340, base, 28, 654);
  nearPine(p, 404, base, 32, 655);
  // sandbag positions
  sandbags(p, 84, base, 3);
  sandbags(p, 304, base, 3);
  // fuel barrels
  barrel(p, 190, base, 5, 14, S.barrel, 0x141c28);
  barrel(p, 204, base, 5, 14, S.barrel, 0x141c28);
  barrel(p, 212, base, 4, 11, S.barrel, 0x141c28);
  barrel(p, 374, base, 5, 14, S.barrel, 0x141c28);
  // snow caps on the barrels
  for (const bx of [190, 204, 212, 374]) {
    wrapX(bx, 5, (x0) => p.rect(Math.round(x0 - 4), base - 15, 9, 2, S.snow[3]));
  }
  p.tint(0x506e92, 0.12);
  return p;
}

// ---------- foreground: dark snowy branches and icicles ----------

function branchSegment(p: Pix, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number): void {
  // draw the same segment shifted by a full tile so it wraps horizontally
  for (const dx of [-TILE_W, 0, TILE_W]) {
    p.capsule(x0 + dx, y0, x1 + dx, y1, r0, r1, S.fg, { dither: false });
  }
}

function branchSnow(p: Pix, x0: number, y0: number, x1: number, y1: number, off: number, seed: number): void {
  const r = rng(seed);
  const steps = Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
  for (const dx of [-TILE_W, 0, TILE_W]) {
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = Math.round(x0 + (x1 - x0) * t + dx);
      const y = Math.round(y0 + (y1 - y0) * t - off);
      if (r() < 0.28) continue;
      p.px(x, y, S.fgSnow[r() < 0.35 ? 3 : 2]);
      if (r() < 0.5) p.px(x, y + 1, S.fgSnow[1]);
    }
  }
}

function icicleAt(p: Pix, x: number, y: number, len: number): void {
  for (const dx of [-TILE_W, 0, TILE_W]) {
    for (let k = 0; k < len; k++) {
      const c = k < 2 ? S.ice[3] : k < len - 2 ? S.ice[2] : S.ice[1];
      p.px(x + dx, y + k, c, 220);
      if (k < len / 2) p.px(x + dx + 1, y + k, S.ice[1], 170);
    }
    p.px(x + dx, y + len, S.ice[0], 150);
  }
}

export function snowFg(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  // pine bough crossing the left/top seam, with smaller side twigs
  branchSegment(p, -12, 6, 96, 30, 3.4, 2.0);
  branchSegment(p, 20, 14, 62, 42, 1.8, 1.0);
  branchSegment(p, 60, 22, 118, 34, 1.6, 0.9);
  branchSegment(p, 8, 12, 30, 50, 1.5, 0.8);
  // second bough crossing the right/top seam (wrapped copy of a segment near x=-14 is avoided; draw near right edge)
  branchSegment(p, 438, 4, 366, 28, 3.0, 1.8);
  branchSegment(p, 410, 14, 380, 40, 1.5, 0.8);
  branchSegment(p, 372, 22, 330, 32, 1.4, 0.8);
  // snow on the upper edges of the boughs
  branchSnow(p, -12, 6, 96, 30, 3, 661);
  branchSnow(p, 20, 14, 62, 42, 2, 662);
  branchSnow(p, 60, 22, 118, 34, 2, 663);
  branchSnow(p, 438, 4, 366, 28, 3, 664);
  branchSnow(p, 410, 14, 380, 40, 2, 665);
  // needle tufts (small dark clusters) along the boughs
  const r = rng(666);
  for (const [bxp, byp] of [[18, 14], [46, 21], [82, 28], [408, 12], [390, 21], [354, 28]] as const) {
    for (const dx of [-TILE_W, 0, TILE_W]) {
      for (let i = 0; i < 5; i++) {
        const nx = bxp + dx + Math.round((r() - 0.5) * 10);
        const ny = byp + Math.round((r() - 0.5) * 8);
        p.ellipse(nx, ny, 3, 1.4, S.fg, { dither: false });
        if (r() < 0.6) p.px(nx - 2, ny - 1, S.fgSnow[1]);
      }
    }
  }
  // icicles hanging from the boughs
  for (const [ix, iy, len] of [[30, 34, 10], [44, 38, 6], [66, 30, 12], [84, 32, 7], [108, 33, 8], [424, 24, 9], [400, 30, 12], [386, 34, 6], [356, 30, 9]] as const) {
    icicleAt(p, ix, iy, len);
  }
  return p;
}

// ---------- falling snow tiles (seamless both directions) ----------

function drawFlakeWrap(p: Pix, x: number, y: number, fn: (cx: number, cy: number) => void): void {
  for (const dx of [-TILE_W, 0, TILE_W]) {
    for (const dy of [-TILE_H, 0, TILE_H]) {
      const cx = Math.round(x) + dx;
      const cy = Math.round(y) + dy;
      if (cx < -4 || cx > TILE_W + 4 || cy < -4 || cy > TILE_H + 4) continue;
      fn(cx, cy);
    }
  }
}

export function snowFlakesBack(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const r = rng(671);
  const colors = [0x9cb8d8, 0xb8d2ec, 0xd4e8fa];
  for (let i = 0; i < 120; i++) {
    const x = Math.floor(r() * TILE_W);
    const y = Math.floor(r() * TILE_H);
    const c = colors[Math.floor(r() * colors.length)];
    const a = Math.floor(120 + r() * 80);
    const big = r() < 0.18;
    drawFlakeWrap(p, x, y, (cx, cy) => {
      p.px(cx, cy, c, a);
      if (big) {
        p.px(cx + 1, cy, c, Math.floor(a * 0.65));
        p.px(cx, cy + 1, c, Math.floor(a * 0.55));
      }
    });
  }
  return p;
}

export function snowFlakesFront(): Pix {
  const p = new Pix(TILE_W, TILE_H);
  const r = rng(672);
  for (let i = 0; i < 30; i++) {
    const x = Math.floor(r() * TILE_W);
    const y = Math.floor(r() * TILE_H);
    const a = Math.floor(48 + r() * 46);
    const c = r() < 0.5 ? 0xc2daf2 : 0xd8ecfc;
    const size = r() < 0.55 ? 2 : 3;
    drawFlakeWrap(p, x, y, (cx, cy) => {
      if (size === 2) {
        p.px(cx, cy, c, a);
        p.px(cx + 1, cy, c, Math.floor(a * 0.7));
        p.px(cx, cy + 1, c, Math.floor(a * 0.65));
        p.px(cx + 1, cy + 1, c, Math.floor(a * 0.5));
      } else {
        p.px(cx + 1, cy, c, a);
        p.px(cx, cy + 1, c, Math.floor(a * 0.85));
        p.px(cx + 1, cy + 1, c, Math.floor(a * 0.7));
        p.px(cx + 2, cy + 1, c, Math.floor(a * 0.6));
        p.px(cx + 1, cy + 2, c, Math.floor(a * 0.55));
      }
    });
  }
  return p;
}

// keep GROUND_ROW import used for potential future use; silence unused warning
void GROUND_ROW;
