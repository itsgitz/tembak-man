// App icon generator: Caping's head with the straw hat, on a warm sunset disc in a square.
// Usage: bun scripts/app-icon.ts   (writes static/icons/*.png and static/favicon.png)
// Pixel art drawn at 64x64, then scaled with nearest-neighbour to each output size.
// The 512 icon is maskable: hat and face sit inside the central 80% circle; the square is filled.

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Pix } from '../src/lib/game/render/pixel/pix.js';
import { buildPlayerTorsoFrames } from '../src/lib/game/render/factories/player-frames.js';

const N = 64;
const OUT = 0x120c14;

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}
function mix(c1: number, c2: number, t: number): number {
  const r = lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t);
  const g = lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t);
  const b = lerp(c1 & 255, c2 & 255, t);
  return (r << 16) | (g << 8) | b;
}

function drawIcon(): Pix {
  const p = new Pix(N, N);
  // sunset sky: deep plum at the top, warm orange at the bottom
  for (let y = 0; y < N; y++) {
    const c = mix(0x2a1a4a, 0xf07a3a, y / (N - 1));
    for (let x = 0; x < N; x++) p.px(x, y, c);
  }
  // sun disc with a dark ring
  const cx = 32;
  const cy = 30;
  p.ellipse(cx, cy, 23, 23, [OUT]);
  p.ellipse(cx, cy, 21.5, 21.5, [0xffa640, 0xffc040, 0xffd868]);
  // the in-game Caping, from the hat down to the shoulders (the gun starts below row 36)
  const hero = buildPlayerTorsoFrames('caping').idle[0];
  const bust = new Pix(48, 33);
  bust.blit(hero, -8, -3);
  p.blit(bust, 8, 19);
  // shoulders end in a dark strip, so the bust does not look cut off
  p.rect(20, 51, 26, 1, OUT);
  return p;
}

/** Square dark frame, 2 px, around the whole icon. */
function frame(p: Pix): void {
  for (let i = 0; i < N; i++) {
    for (let t = 0; t < 2; t++) {
      p.px(i, t, OUT);
      p.px(i, N - 1 - t, OUT);
      p.px(t, i, OUT);
      p.px(N - 1 - t, i, OUT);
    }
  }
}

/** Nearest-neighbour resample to size x size. */
function resample(src: Pix, size: number): Pix {
  const out = new Pix(size, size);
  for (let y = 0; y < size; y++) {
    const sy = Math.min(N - 1, Math.floor(((y + 0.5) * N) / size));
    for (let x = 0; x < size; x++) {
      const sx = Math.min(N - 1, Math.floor(((x + 0.5) * N) / size));
      const si = (sy * N + sx) * 4;
      const a = src.data[si + 3];
      if (a === 0) continue;
      out.px(x, y, (src.data[si] << 16) | (src.data[si + 1] << 8) | src.data[si + 2], a);
    }
  }
  return out;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const b of buf) {
    let c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, c]);
}

/** RGBA PNG. Pixels with alpha 0 stay transparent. */
function encodePng(p: Pix): Buffer {
  const rows = Buffer.alloc((p.w * 4 + 1) * p.h);
  for (let y = 0; y < p.h; y++) {
    rows[y * (p.w * 4 + 1)] = 0;
    for (let x = 0; x < p.w * 4; x++) rows[y * (p.w * 4 + 1) + 1 + x] = p.data[y * p.w * 4 + x];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(p.w, 0);
  ihdr.writeUInt32BE(p.h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const base = drawIcon();
frame(base);
const outputs: Array<[string, number]> = [
  ['static/icons/icon-128.png', 128],
  ['static/icons/icon-192.png', 192],
  ['static/icons/icon-512.png', 512],
  ['static/icons/apple-touch-icon.png', 180],
  ['static/favicon.png', 64],
];
for (const [file, size] of outputs) {
  writeFileSync(file, encodePng(resample(base, size)));
  console.log(`wrote ${file} (${size}x${size})`);
}
