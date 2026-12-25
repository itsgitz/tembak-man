// Contact sheet for pixel sprites. Runs under bun, no DOM.
// Usage: bun scripts/sprite-sheet.ts <module path> <builder export name> <out.png> [scale=6] [arg]
// arg (optional) is passed to the builder, e.g. a hero or boss id: 'kurir', 'truk'.
// One PNG row per anim, frames left to right, nearest-neighbour scaled, over a sky-blue background.
// Row names are printed to stdout in row order (top row first).

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Pix } from '../src/lib/game/render/pixel/pix.js';

const BG: [number, number, number] = [0x7f, 0xb0, 0xd8];
const GAP = 4; // scaled pixels between frames / rows
const MARGIN = 8;

const [, , modPath, exportName, outPath, scaleArg, builderArg] = process.argv;
if (!modPath || !exportName || !outPath) {
  console.error('usage: bun scripts/sprite-sheet.ts <module path> <export name> <out.png> [scale=6] [builder arg]');
  process.exit(2);
}
const scale = scaleArg ? Number(scaleArg) : 6;
if (!Number.isInteger(scale) || scale < 1) {
  console.error('scale must be a positive integer');
  process.exit(2);
}

const mod = await import(pathToFileURL(resolve(modPath)).href);
const builder = mod[exportName];
if (typeof builder !== 'function') {
  console.error(`export '${exportName}' is not a function in ${modPath}`);
  process.exit(2);
}
const frames: Record<string, Pix[]> = builderArg === undefined ? builder() : builder(builderArg);
const names = Object.keys(frames);
if (names.length === 0) {
  console.error('builder returned no anims');
  process.exit(2);
}

let fw = 0;
let fh = 0;
let maxCols = 0;
for (const name of names) {
  const list = frames[name];
  if (list.length === 0) throw new Error(`anim ${name} has no frames`);
  for (const f of list) {
    if (fw === 0) { fw = f.w; fh = f.h; }
    if (f.w !== fw || f.h !== fh) throw new Error(`anim ${name}: frame ${f.w}x${f.h}, expected ${fw}x${fh}`);
  }
  maxCols = Math.max(maxCols, list.length);
}

const cellW = fw * scale;
const cellH = fh * scale;
const width = MARGIN * 2 + maxCols * cellW + (maxCols - 1) * GAP;
const height = MARGIN * 2 + names.length * cellH + (names.length - 1) * GAP;

// RGB canvas, filled with the background
const canvas = new Uint8Array(width * height * 3);
for (let i = 0; i < width * height; i++) {
  canvas[i * 3] = BG[0];
  canvas[i * 3 + 1] = BG[1];
  canvas[i * 3 + 2] = BG[2];
}

names.forEach((name, row) => {
  const top = MARGIN + row * (cellH + GAP);
  frames[name].forEach((f, col) => {
    const left = MARGIN + col * (cellW + GAP);
    for (let py = 0; py < fh; py++) {
      for (let px = 0; px < fw; px++) {
        const si = (py * fw + px) * 4;
        const a = f.data[si + 3] / 255;
        if (a === 0) continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const x = left + px * scale + sx;
            const y = top + py * scale + sy;
            const di = (y * width + x) * 3;
            for (let c = 0; c < 3; c++) {
              canvas[di + c] = Math.round(f.data[si + c] * a + canvas[di + c] * (1 - a));
            }
          }
        }
      }
    }
  });
});

// PNG encoding (RGB, 8-bit, filter 0 per scanline)
const raw = Buffer.alloc((width * 3 + 1) * height);
for (let y = 0; y < height; y++) {
  raw[y * (width * 3 + 1)] = 0;
  Buffer.from(canvas.buffer, y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(width, 0);
ihdr.writeUInt32BE(height, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type RGB
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync(outPath, png);

console.log(`wrote ${outPath} (${width}x${height}, scale ${scale}, frame ${fw}x${fh})`);
names.forEach((name, row) => {
  console.log(`row ${row}: ${name} (${frames[name].length} frames)`);
});
