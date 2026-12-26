import { Pix, RAMPS, rng } from '../pixel/pix.js';
import type { Ramp } from '../pixel/pix.js';

// Pixel frames for the FX layer. Presentation only. Every export returns one anim-keyed
// frame list whose frames share one size (a requirement of bakeSheet).

export const SMOKE_RAMP = [0x2a1c1c, 0x4a3430, 0x6e5443, 0x947a62, 0xb8a486] as const;
export const SMOKE_CYAN_RAMP = [0x10182a, 0x1e2e44, 0x34485e, 0x52687c, 0x7890a0] as const;
export const PUFF_RAMP = [0x3a3238, 0x625a5e, 0x8e8688, 0xb8b0ac, 0xdcd6cc] as const;

const WHITE = 0xffffff;

/** Flat (undithered, unshaded) disc. */
function disc(p: Pix, cx: number, cy: number, r: number, color: number): void {
  if (r < 0.5) return;
  p.ellipse(cx, cy, r, r, [color], { dither: false });
}

/** Make pixels inside a disc fully transparent (smoke holes). */
function punch(p: Pix, cx: number, cy: number, r: number): void {
  if (r < 0.5) return;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 0 || y < 0 || x >= p.w || y >= p.h) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) p.data[(y * p.w + x) * 4 + 3] = 0;
    }
  }
}

interface Lump {
  a: number;    // angle around the centre
  d: number;    // distance from centre (grows over time)
  r: number;    // peak fireball radius
  rise: number; // how far this lump's smoke climbs
  hA: number;   // hole angle inside the smoke lump
  hD: number;   // hole distance (fraction of lump radius)
}

/**
 * Explosion flipbook. Frame 0 = white flash core. Then a billowing fireball from overlapping
 * shaded lumps (yellow top, red bottom), a dark-red phase, and warm brown-grey smoke that rises,
 * then breaks into separate shrinking puffs. Positions are kept inside the frame (no edge clipping).
 */
export function buildBlast(size: number, frameCount: number, seed: number, cyan: boolean): Pix[] {
  const S = size / 2;
  const rand = rng(seed);
  const LUMPS = 7;
  const lumps: Lump[] = [];
  for (let i = 0; i < LUMPS; i++) {
    lumps.push({
      a: (i / LUMPS) * Math.PI * 2 + (rand() - 0.5) * 0.8,
      d: S * (0.12 + rand() * 0.28),
      r: S * (0.32 + rand() * 0.14),
      rise: 0.4 + rand() * 0.6,
      hA: rand() * Math.PI * 2,
      hD: 0.3 + rand() * 0.4,
    });
  }
  const fireRamp = cyan ? RAMPS.cyanGlow : RAMPS.fire;
  const hotRamp = cyan ? RAMPS.cyanGlow : RAMPS.redGlow;
  const smokeRamp = cyan ? SMOKE_CYAN_RAMP : SMOKE_RAMP;
  const frames: Pix[] = [];

  for (let f = 0; f < frameCount; f++) {
    const t = f / (frameCount - 1);
    const p = new Pix(size, size);

    if (f === 0) {
      disc(p, S, S, S * 0.4, cyan ? 0x7ae6ff : 0xffb830);
      disc(p, S, S, S * 0.27, cyan ? 0xd8fbff : WHITE);
      frames.push(p);
      continue;
    }

    const grow = Math.min(1, Math.pow(Math.min(1, t / 0.35), 0.5) * 1.1);
    const fire = Math.max(0, 1 - Math.max(0, t - 0.4) / 0.42);
    const smokeAmt = Math.max(0, Math.min(1, (t - 0.42) / 0.33));
    const flash = Math.max(0, 1 - t * 4);
    if (flash > 0) disc(p, S, S, S * 0.3 * flash + 1, WHITE);

    const centres: [number, number][] = lumps.map((L) => {
      const spread = 0.35 + 0.65 * grow;
      return [S + Math.cos(L.a) * L.d * spread * 1.2, S + 0.1 * S + Math.sin(L.a) * L.d * spread * 0.9];
    });
    const rise = (L: Lump) => t * S * 0.42 * L.rise;

    // pass 1: fire lumps
    lumps.forEach((L, i) => {
      const [cx, cy] = centres[i];
      const fr = L.r * grow * Math.sqrt(fire);
      if (fr < 0.8) return;
      p.ellipse(cx, cy, fr, fr * 0.9, t > 0.5 ? hotRamp : fireRamp);
      if (t < 0.6) p.ellipse(cx, cy - fr * 0.18, fr * 0.5, fr * 0.45, fireRamp);
    });

    // pass 2: warm brown-grey smoke billows and rises; after t=0.72 it splits into puffs
    if (smokeAmt > 0 && t < 0.72) {
      lumps.forEach((L, i) => {
        const [cx, cy] = centres[i];
        const sr = L.r * (0.5 + 0.5 * smokeAmt) * (1 - 0.15 * t);
        const sy = cy - rise(L);
        p.ellipse(cx, sy, sr * 1.25, sr * 0.7, smokeRamp);
        p.ellipse(cx + sr * 0.3, sy - sr * 0.35, sr * 0.7, sr * 0.6, smokeRamp);
      });
    }
    if (t >= 0.72) {
      // separate shrinking puffs, fewer and smaller each frame
      const k = (t - 0.72) / 0.28; // 0..1
      lumps.forEach((L, i) => {
        const [cx, cy] = centres[i];
        const sy = cy - rise(L);
        const pr = L.r * (0.7 - 0.6 * k);
        if (pr < 0.8) return;
        p.ellipse(cx + Math.cos(L.hA) * pr * 0.6, sy + Math.sin(L.hA) * pr * 0.4, pr, pr * 0.85, smokeRamp);
        if (k < 0.7) p.ellipse(cx - pr * 0.8, sy + pr * 0.6, pr * 0.6, pr * 0.5, smokeRamp);
      });
    }

    // pass 3: holes in the smoke for the middle-late frames
    if (t > 0.7 && t < 0.9) {
      const h = (t - 0.7) / 0.2;
      lumps.forEach((L, i) => {
        const [cx, cy] = centres[i];
        const sr = L.r * (0.5 + 0.5 * smokeAmt);
        const sy = cy - rise(L);
        punch(p, cx + Math.cos(L.hA) * sr * L.hD, sy + Math.sin(L.hA) * sr * L.hD, sr * 0.3 * h);
      });
    }

    if (cyan && f >= 1 && f <= frameCount - 3) {
      for (let b = 0; b < 2; b++) {
        let x = S;
        let y = S;
        let a = rand() * Math.PI * 2;
        for (let s = 0; s < 4; s++) {
          a += (rand() - 0.5) * 1.4;
          const len = S * (0.2 + rand() * 0.15);
          const nx = Math.max(2, Math.min(size - 3, x + Math.cos(a) * len));
          const ny = Math.max(2, Math.min(size - 3, y + Math.sin(a) * len));
          p.line(x, y, nx, ny, WHITE);
          x = nx;
          y = ny;
        }
      }
    }

    frames.push(p);
  }
  return frames;
}

/**
 * Irregular smoke cluster: overlapping lit spheres (ellipse() shades each one from the light
 * direction), a larger dark body under a few lighter lobes. t = 0..1 progress: the cluster
 * rises and grows. Deterministic for a given seed.
 */
export function smokeCloud(p: Pix, cx: number, cy: number, scale: number, t: number, seed: number, ramp: Ramp): void {
  const rand = rng(seed);
  const rise = t * scale * 9;
  const grow = scale * (3.2 + 2.4 * t); // base radius in px, grows over the flipbook
  const lobes = 5;
  for (let k = 0; k < lobes; k++) {
    const side = k % 2 === 0 ? -1 : 1;
    const x = cx + side * (1 + k * 1.4 + rand() * 1.2) * scale + Math.sin(t * 3 + k) * 0.6;
    const y = cy - k * 1.3 * scale - rise * (0.55 + 0.15 * k);
    const r = grow * (1.0 - k * 0.1) * (0.85 + 0.3 * rand());
    p.ellipse(x, y + r * 0.2, r, r * 0.8, ramp.slice(0, 3));
    p.ellipse(x - r * 0.15, y - r * 0.2, r * 0.7, r * 0.6, ramp.slice(1));
  }
  // lit top-left lobe on the leading edge
  p.ellipse(cx - grow * 0.4, cy - rise - grow * 0.9, grow * 0.55, grow * 0.45, ramp.slice(3));
}

export function buildExplosionBig(): Record<string, Pix[]> {
  return { boom: buildBlast(104, 12, 1001, false) };
}

export function buildExplosionSmall(): Record<string, Pix[]> {
  return { boom: buildBlast(48, 9, 2002, false) };
}

export function buildExplosionCyan(): Record<string, Pix[]> {
  return { boom: buildBlast(48, 9, 3003, true) };
}

/** Small metal shard, 4 rotation frames, dark outline for readability on bright sky. */
export function buildDebris(): Record<string, Pix[]> {
  const base: [number, number][] = [[-2.4, -1], [2.2, -1.6], [1.2, 2.2], [-1.8, 1.6]];
  const frames: Pix[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.35 * k;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const pts = base.map(([x, y]): [number, number] => [3.5 + x * c - y * s, 3.5 + x * s + y * c]);
    const p = new Pix(7, 7).poly(pts, RAMPS.steel).outline(0x120c14);
    frames.push(p);
  }
  return { spin: frames };
}

function sparkFrames(palette: Record<string, number>): Pix[] {
  return [
    new Pix(3, 3).bitmap(0, 0, ['.Y.', 'YWY', '.Y.'], palette),
    new Pix(3, 3).bitmap(0, 0, ['...', '.W.', '...'], palette),
  ];
}

/** Hot yellow-orange spark, 2 frames. */
export function buildSpark(): Record<string, Pix[]> {
  return { flick: sparkFrames({ Y: 0xffa020, W: 0xfff4c0 }) };
}

/** Cyan spark for drones. */
export function buildSparkCyan(): Record<string, Pix[]> {
  return { flick: sparkFrames({ Y: 0x44e0ff, W: 0xffffff }) };
}

/** Muzzle / dust puff, 4 frames: grows, then breaks into holes. */
export function buildPuff(): Record<string, Pix[]> {
  const f0 = new Pix(10, 10).ellipse(5, 5, 2, 2, PUFF_RAMP);
  const f1 = new Pix(10, 10).ellipse(5, 5, 3.2, 3, PUFF_RAMP);
  const f2 = new Pix(10, 10).ellipse(5, 5, 4, 3.8, PUFF_RAMP);
  punch(f2, 6.5, 3.5, 1);
  const f3 = new Pix(10, 10).ellipse(5, 5, 4.4, 4.1, PUFF_RAMP.slice(0, 4));
  punch(f3, 3.5, 6, 1.4);
  punch(f3, 7, 3, 1);
  return { puff: [f0, f1, f2, f3] };
}

/** Player bullet: hot white core, yellow-orange tapered streak, head on the right. */
export function buildPlayerTracer(): Record<string, Pix[]> {
  const W = 18;
  const H = 5;
  const p = new Pix(W, H);
  for (let x = 0; x < W; x++) {
    const t = x / (W - 1);
    const r = 0.35 + 1.9 * Math.pow(t, 1.4);
    for (let y = 0; y < H; y++) {
      const d = Math.abs(y + 0.5 - 2.5);
      if (d > r) continue;
      const col = d < 0.6 ? WHITE : d < 1.5 ? 0xffe060 : 0xff9020;
      p.px(x, y, col);
    }
  }
  return { streak: [p] };
}

/** Enemy bullet: round red-orange glowing orb, 2 pulse frames. */
export function buildEnemyOrb(): Record<string, Pix[]> {
  const orb = (core: number): Pix =>
    new Pix(9, 9)
      .ellipse(4.5, 4.5, 4.2, 4.2, RAMPS.redGlow)
      .ellipse(4.5, 4.5, core, core, RAMPS.fire, { dither: false });
  return { orb: [orb(2), orb(2.5)] };
}

/**
 * Machine gun tracer: longer than the pistol's, a white-hot 2 px core in an orange sheath that
 * thins to a tail. The nose is on the right.
 */
export function buildMachineGunTracer(): Record<string, Pix[]> {
  const W = 24;
  const H = 4;
  const p = new Pix(W, H);
  for (let x = 0; x < W; x++) {
    const t = x / (W - 1);
    if (t > 0.35 && x < W - 1) { p.px(x, 0, t > 0.7 ? 0xffa030 : 0xe8601c); p.px(x, 3, t > 0.7 ? 0xffa030 : 0xe8601c); }
    p.px(x, 1, t > 0.3 ? 0xfffbe0 : 0xff9a30);
    if (t > 0.12) p.px(x, 2, t > 0.45 ? 0xfffbe0 : 0xffc050);
  }
  return { streak: [p] };
}

/** Shotgun pellet: a fat white-hot round with a long orange trail behind it. 15 x 6 px. */
export function buildShotgunPellet(): Record<string, Pix[]> {
  const p = new Pix(15, 6).bitmap(0, 0, [
    '.......oooYYY..',
    '..ooooYYYWWWWY.',
    'ooooYYYYWWWWWWY',
    'ooooYYYYWWWWWWY',
    '..ooooYYYWWWWY.',
    '.......oooYYY..',
  ], { W: 0xfffbe0, Y: 0xffd84a, o: 0xe8601c });
  return { pellet: [p] };
}

/**
 * Rocket: olive body with a red nose cone, fins at the back and a porthole. 18 x 8 px, pointing right.
 * Two exhaust frames flicker in turn.
 */
export function buildRocket(): Record<string, Pix[]> {
  const OLIVE = 0x6b7a34;
  const OLIVE_LIGHT = 0x9aa84e;
  const OLIVE_SHADE = 0x3c4620;
  const RED = 0xc83a2a;
  const RED_LIGHT = 0xe85a40;
  const FIN = 0x4a4f5c;
  const FIN_LIGHT = 0x7c8498;
  const frames = [0, 1].map((f) => {
    const p = new Pix(18, 8);
    // exhaust flicker: a long orange flame, then a short hot one
    if (f === 0) {
      p.rect(0, 3, 3, 2, 0xff8a1a).rect(0, 3, 2, 2, 0xffd84a);
    } else {
      p.rect(0, 2, 2, 4, 0xe8601c).rect(0, 3, 1, 2, 0xfffbe0);
    }
    // body: lit top, dark underside
    p.rect(3, 2, 11, 4, OLIVE).rect(3, 2, 11, 1, OLIVE_LIGHT).rect(3, 5, 11, 1, OLIVE_SHADE);
    p.rect(8, 3, 2, 2, 0x2a2c44); // porthole
    // fins above and below the tail
    p.rect(3, 0, 2, 2, FIN).rect(3, 0, 2, 1, FIN_LIGHT);
    p.rect(3, 6, 2, 2, FIN).rect(3, 7, 2, 1, FIN_LIGHT);
    // red nose cone, tapering to the tip
    p.rect(14, 2, 2, 4, RED).rect(16, 3, 1, 2, RED_LIGHT);
    return p;
  });
  return { fly: frames };
}
