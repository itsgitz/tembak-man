// Pure pixel-buffer library for procedural sprites. No DOM, no three.
// Origin top-left, y grows down. Integer pixels, no antialiasing.
// Colours are 0xRRGGBB numbers. Alpha is 0..255 (0 or 255 unless a caller passes one).

/** One world unit = PX_PER_UNIT pixels. Shared by sprite.ts (re-export) and frame builders. */
export const PX_PER_UNIT = 16;

export type Ramp = readonly number[];

export interface EllipseOpts {
  /** 2x2 ordered dither at band edges. Default true. */
  dither?: boolean;
}

export interface PolyOpts {
  /** Flat shade index 0..4. When omitted, shades top (light) to bottom (dark). */
  shade?: number;
}

/** Upper-front light, y down. Normalised (0.35,-0.75,0.55). */
const LIGHT = normalise3(0.35, -0.75, 0.55);
const AMBIENT = 0.12;
const BAYER = [
  [0.125, 0.625],
  [0.875, 0.375],
] as const;

function normalise3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function hexOf(color: number): [number, number, number] {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

/** Quantise a lit intensity 0..1 to a ramp index, with optional ordered dither at band edges. */
function rampIndex(intensity: number, ramp: Ramp, x: number, y: number, dither: boolean): number {
  const n = ramp.length;
  const v = Math.max(0, Math.min(0.999999, intensity)) * n;
  const base = Math.floor(v);
  if (!dither) return base;
  const frac = v - base;
  // weight 1 exactly on a band edge, 0 in the middle of a band; dither zone = 0.2 each side
  const edge = Math.max(0, 1 - Math.min(frac, 1 - frac) / 0.2);
  if (edge <= 0) return base;
  const threshold = BAYER[y & 1][x & 1];
  const shifted = v + (threshold - 0.5) * edge * 0.9;
  return Math.max(0, Math.min(n - 1, Math.floor(shifted)));
}

export class Pix {
  readonly w: number;
  readonly h: number;
  data: Uint8ClampedArray;

  constructor(w: number, h: number) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 0 || h < 0) {
      throw new RangeError(`Pix size must be non-negative integers, got ${w}x${h}`);
    }
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  /** Set one pixel. Out-of-bounds writes are ignored. */
  px(x: number, y: number, color: number, alpha = 255): this {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return this;
    const i = (iy * this.w + ix) * 4;
    const [r, g, b] = hexOf(color);
    this.data[i] = r;
    this.data[i + 1] = g;
    this.data[i + 2] = b;
    this.data[i + 3] = clampByte(alpha);
    return this;
  }

  /** Read one pixel as [r, g, b, a]. Out-of-bounds returns transparent black. */
  get(x: number, y: number): [number, number, number, number] {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return [0, 0, 0, 0];
    const i = (iy * this.w + ix) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  rect(x: number, y: number, w: number, h: number, color: number): this {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) this.px(xx, yy, color);
    }
    return this;
  }

  /** Bresenham line, both ends inclusive. */
  line(x0: number, y0: number, x1: number, y1: number, color: number): this {
    let x = Math.floor(x0);
    let y = Math.floor(y0);
    const ex = Math.floor(x1);
    const ey = Math.floor(y1);
    const dx = Math.abs(ex - x);
    const dy = -Math.abs(ey - y);
    const sx = x < ex ? 1 : -1;
    const sy = y < ey ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x, y, color);
      if (x === ex && y === ey) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
    return this;
  }

  /** Sphere-shaded filled ellipse. Pixel centres (x+0.5, y+0.5) inside the ellipse are painted. */
  ellipse(cx: number, cy: number, rx: number, ry: number, ramp: Ramp, opts: EllipseOpts = {}): this {
    const dither = opts.dither ?? true;
    const [lx, ly, lz] = LIGHT;
    for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
      for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1) continue;
        const nz = Math.sqrt(1 - d2);
        const dot = Math.max(0, nx * lx + ny * ly + nz * lz);
        const idx = rampIndex(AMBIENT + (1 - AMBIENT) * dot, ramp, x, y, dither);
        this.px(x, y, ramp[idx]);
      }
    }
    return this;
  }

  /** Tapered limb, cylinder-shaded with the same light. Radius interpolates r0 -> r1 along the axis. */
  capsule(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, ramp: Ramp, opts: EllipseOpts = {}): this {
    const dither = opts.dither ?? true;
    const [lx, ly, lz] = LIGHT;
    const minX = Math.floor(Math.min(x0 - r0, x1 - r1)) - 1;
    const maxX = Math.ceil(Math.max(x0 + r0, x1 + r1)) + 1;
    const minY = Math.floor(Math.min(y0 - r0, y1 - r1)) - 1;
    const maxY = Math.ceil(Math.max(y0 + r0, y1 + r1)) + 1;
    const vx = x1 - x0;
    const vy = y1 - y0;
    const len2 = vx * vx + vy * vy || 1e-9;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const t = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / len2));
        const r = r0 + (r1 - r0) * t;
        const cxp = x0 + vx * t;
        const cyp = y0 + vy * t;
        const ox = (px - cxp) / r;
        const oy = (py - cyp) / r;
        const d2 = ox * ox + oy * oy;
        if (d2 > 1 || r <= 0) continue;
        const nz = Math.sqrt(1 - d2);
        const dot = Math.max(0, ox * lx + oy * ly + nz * lz);
        const idx = rampIndex(AMBIENT + (1 - AMBIENT) * dot, ramp, x, y, dither);
        this.px(x, y, ramp[idx]);
      }
    }
    return this;
  }

  /**
   * Bevelled metal panel.
   * Top row = ramp[4] (highlight), bottom row = ramp[0] (dark), left column = ramp[1] (dark back),
   * body = ramp[3] at the top sliding to ramp[2] at the bottom (slight vertical gradient).
   */
  box(x: number, y: number, w: number, h: number, ramp: Ramp): this {
    if (w < 3 || h < 3) return this.rect(x, y, w, h, ramp[2]);
    for (let xx = x; xx < x + w; xx++) this.px(xx, y, ramp[4]);
    for (let xx = x; xx < x + w; xx++) this.px(xx, y + h - 1, ramp[0]);
    for (let yy = y; yy < y + h; yy++) this.px(x, yy, ramp[1]);
    const bodyTop = y + 1;
    const bodyH = h - 2;
    for (let yy = bodyTop; yy < bodyTop + bodyH; yy++) {
      const t = bodyH <= 1 ? 0 : (yy - bodyTop) / (bodyH - 1);
      const colour = t < 0.5 ? ramp[3] : ramp[2];
      for (let xx = x + 1; xx < x + w; xx++) this.px(xx, yy, colour);
    }
    return this;
  }

  /**
   * Filled polygon (even-odd, pixel centres). Default shading: top light -> bottom dark over the bbox.
   * opts.shade fixes one ramp index for the whole polygon.
   */
  poly(points: [number, number][], ramp: Ramp, opts: PolyOpts = {}): this {
    if (points.length < 3) return this;
    let minY = Infinity;
    let maxY = -Infinity;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const [px, py] of points) {
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
    }
    const n = ramp.length;
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        if (!pointInPoly(x + 0.5, y + 0.5, points)) continue;
        let idx: number;
        if (opts.shade !== undefined) {
          idx = Math.max(0, Math.min(n - 1, opts.shade));
        } else {
          const t = maxY === minY ? 0 : (y + 0.5 - minY) / (maxY - minY);
          idx = Math.max(0, Math.min(n - 1, n - 1 - Math.floor(t * n)));
        }
        this.px(x, y, ramp[idx]);
      }
    }
    return this;
  }

  /**
   * Hand-drawn detail. '.' or ' ' is transparent; any other character must be in palette.
   * Rows are drawn top to bottom starting at (x, y).
   */
  bitmap(x: number, y: number, rows: string[], palette: Record<string, number>): this {
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const c = row[rx];
        if (c === '.' || c === ' ') continue;
        const color = palette[c];
        if (color === undefined) throw new Error(`bitmap: no palette entry for '${c}' at row ${ry} col ${rx}`);
        this.px(x + rx, y + ry, color);
      }
    });
    return this;
  }

  /** Paint transparent pixels that are 4-adjacent to an opaque pixel. Reads the original alpha, so no chaining. */
  outline(color = 0x120c14): this {
    const src = this.data;
    const w = this.w;
    const h = this.h;
    const add: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (src[(y * w + x) * 4 + 3] !== 0) continue;
        const near =
          (x > 0 && src[(y * w + x - 1) * 4 + 3] > 0) ||
          (x < w - 1 && src[(y * w + x + 1) * 4 + 3] > 0) ||
          (y > 0 && src[((y - 1) * w + x) * 4 + 3] > 0) ||
          (y < h - 1 && src[((y + 1) * w + x) * 4 + 3] > 0);
        if (near) add.push(x, y);
      }
    }
    for (let i = 0; i < add.length; i += 2) this.px(add[i], add[i + 1], color);
    return this;
  }

  /** Copy src onto this at (dx, dy). Alpha-blends partial pixels; skips fully transparent source pixels. */
  blit(src: Pix, dx: number, dy: number, opts: { flipX?: boolean } = {}): this {
    for (let sy = 0; sy < src.h; sy++) {
      for (let sx = 0; sx < src.w; sx++) {
        const si = (sy * src.w + sx) * 4;
        const sa = src.data[si + 3];
        if (sa === 0) continue;
        const tx = opts.flipX ? dx + (src.w - 1 - sx) : dx + sx;
        const ty = dy + sy;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const ti = (ty * this.w + tx) * 4;
        if (sa === 255) {
          this.data[ti] = src.data[si];
          this.data[ti + 1] = src.data[si + 1];
          this.data[ti + 2] = src.data[si + 2];
          this.data[ti + 3] = 255;
        } else {
          const a = sa / 255;
          for (let c = 0; c < 3; c++) {
            this.data[ti + c] = this.data[ti + c] * (1 - a) + src.data[si + c] * a;
          }
          this.data[ti + 3] = Math.max(this.data[ti + 3], sa);
        }
      }
    }
    return this;
  }

  clone(): Pix {
    const p = new Pix(this.w, this.h);
    p.data.set(this.data);
    return p;
  }

  /** Recolour opaque pixels in place. fn receives 0xRRGGBB and returns 0xRRGGBB. */
  mapColors(fn: (color: number, x: number, y: number) => number): this {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.data[i + 3] === 0) continue;
        const c = fn((this.data[i] << 16) | (this.data[i + 1] << 8) | this.data[i + 2], x, y);
        const [r, g, b] = hexOf(c);
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
      }
    }
    return this;
  }

  /** Mix opaque pixels toward colour by amount 0..1, in place. Alpha unchanged. Use tint(0xffffff, 0.85) for hit flash. */
  tint(color: number, amount: number): this {
    const t = Math.max(0, Math.min(1, amount));
    const [tr, tg, tb] = hexOf(color);
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] === 0) continue;
      this.data[i] += (tr - this.data[i]) * t;
      this.data[i + 1] += (tg - this.data[i + 1]) * t;
      this.data[i + 2] += (tb - this.data[i + 2]) * t;
    }
    return this;
  }

  /**
   * Ramp-safe speckle: on opaque pixels only, each pixel becomes a random ramp colour with
   * probability `amount`. Output colours always come from the ramp, so the palette stays closed.
   */
  noise(seed: number, amount: number, ramp: Ramp): this {
    const rand = rng(seed);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.data[i + 3] === 0) continue;
        if (rand() >= amount) continue;
        const [r, g, b] = hexOf(ramp[Math.floor(rand() * ramp.length)]);
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
      }
    }
    return this;
  }
}

function pointInPoly(px: number, py: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Seeded PRNG (mulberry32). Returns floats in [0, 1). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Warm, hue-shifted ramps: dark -> light. Shadows drift to purple/blue, lights drift to yellow.
export const RAMPS = {
  skin:       [0x4a2a3e, 0x7a4a4a, 0xa8706a, 0xd6a07a, 0xf7d59a],
  hairBlond:  [0x5a3a2a, 0x8a6030, 0xc09040, 0xe8c060, 0xfff0a0],
  vestRed:    [0x4a1230, 0x7a1e2c, 0xb0302a, 0xe05030, 0xffa050],
  armyGreen:  [0x1e2a3a, 0x2f4a2e, 0x4e7032, 0x7a9440, 0xb4c060],
  khaki:      [0x3a3048, 0x6a5a3a, 0x9a8450, 0xc8ad6a, 0xf0dc98],
  leather:    [0x2a1830, 0x4a2a22, 0x73422a, 0xa0683a, 0xc89a58],
  gunmetal:   [0x1c1e34, 0x30344e, 0x4c5470, 0x7a8294, 0xb0b8c4],
  steel:      [0x2a2c44, 0x4a5068, 0x7c8498, 0xb4bccb, 0xe6ecf2],
  rust:       [0x3a1a28, 0x6a2a24, 0xa04a24, 0xc8742e, 0xe8b050],
  olivePaint: [0x22263a, 0x3a4632, 0x5e6e3a, 0x8c9a4e, 0xbcc470],
  sand:       [0x4a3a4a, 0x7a6448, 0xb09460, 0xd8b878, 0xf6e4a2],
  dirt:       [0x2a1c2a, 0x4a3224, 0x6e4e2a, 0x96703a, 0xbc9450],
  grass:      [0x1a3030, 0x2a4e2e, 0x4a7a34, 0x76a440, 0xb0d058],
  leaf:       [0x163028, 0x244e34, 0x3a7a3e, 0x62a04a, 0x9ccc62],
  rock:       [0x262438, 0x3e3c52, 0x5e5a6e, 0x8a8478, 0xb8b09a],
  wood:       [0x2e1a24, 0x4e2e22, 0x7a4a2a, 0xa86e3a, 0xd09a58],
  bone:       [0x4a4058, 0x7a7068, 0xa89e8a, 0xd2ccb4, 0xf4f0e0],
  fire:       [0x5a0e2a, 0xa0200e, 0xe0501a, 0xffa020, 0xfff4a0],
  cyanGlow:   [0x14407a, 0x1e78b4, 0x34b4e6, 0x7ae6ff, 0xd8fbff],
  redGlow:    [0x4a0a2a, 0x9a1430, 0xd8302a, 0xff6a3a, 0xffd0a0],
  whiteCloth: [0x3a3a5a, 0x7a7a94, 0xb4b4c4, 0xdcdce6, 0xfafaff],
} as const satisfies Record<string, readonly number[]>;
