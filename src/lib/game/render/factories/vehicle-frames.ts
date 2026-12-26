// KURA tank sprite frames. Pure pixel code: no three, no DOM.
// Frame 104x64 px, 16 px per unit. Origin = hitbox bottom-centre at frame (52, 64).
// The 3.6 x 2.2 hitbox body fills x 23..81, y 28..63; the turtle head/cannon, shell dome and hatch
// extend past it. Authored facing RIGHT, bottom-centre on the ground line.
// Layers: treads, hull, shell turret (hex plates + hatch), turtle head/cannon, damage fx, flash, up-arrow.

import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';
import type { HeroId } from '../../heroes.js';
import { HERO_IDS } from '../../heroes.js';
import { buildPlayerTorsoFrames } from './player-frames.js';
import { buildSoldierFrames } from './soldier-frames.js';

export const VEHICLE_FRAME_W = 104;
export const VEHICLE_FRAME_H = 64;
export const VEHICLE_ORIGIN_X = 52;
/** Hatch opening centre column in the frame; the hero head aligns here while driving. */
export const VEHICLE_HATCH_PX = 43;
/** Horizontal shift (world units) of the hero head from the tank centre to the hatch. */
export const VEHICLE_HEAD_DX = (VEHICLE_HATCH_PX - VEHICLE_ORIGIN_X) / 16;
/** World units the hero mesh is raised so only the head shows above the hatch. */
export const VEHICLE_DRIVE_RAISE = 1.5;

const OL = 0x120c14;

const JADE: Ramp = [0x0c2a26, 0x124a40, 0x1b725c, 0x2ca27e, 0x78dcb0];
const JADE_RIM = 0xc4ffe4;
const CREAM: Ramp = [0x46382c, 0x746046, 0xa68c5e, 0xd2b886, 0xf4e6c0];
const CREAM_DK: Ramp = [0x30261e, 0x544434, 0x7e6a48, 0xa68c5e, 0xc8b07e];
const GOLD: Ramp = [0x5e4010, 0x8e6c1c, 0xbe983a, 0xe6c462, 0xfff0a0];
const TRACK: Ramp = [0x12141c, 0x20232e, 0x323846, 0x4a5264, 0x687288];
const STEEL: Ramp = [0x1a202c, 0x2e3848, 0x505e72, 0x8292a6, 0xc0ccd8];
const TURTLE: Ramp = [0x163426, 0x285a3e, 0x408654, 0x6aae6e, 0xaee098];
const TURTLE_DK: Ramp = [0x0e241a, 0x1c3e2a, 0x2e5e3a, 0x467a4c, 0x6a9a64];
const BEAK: Ramp = [0x46361a, 0x806428, 0xb8943a, 0xe2c870, 0xfff4c4];
const RUST: Ramp = [0x341a22, 0x5c2820, 0x8e4222, 0xbc6a2c, 0xe0a24a];
const SMOKE: Ramp = [0x1c1e28, 0x32343e, 0x4e5260, 0x767c8a, 0xaeb4c0];
const FIRE: Ramp = RAMPS.fire;
const SCORCH: Ramp = [0x100c12, 0x1e1618, 0x30221e, 0x44301f, 0x5c4026];

function withHitVariants(base: Record<string, Pix[]>): Record<string, Pix[]> {
  const out: Record<string, Pix[]> = {};
  for (const name of Object.keys(base)) {
    out[name] = base[name];
    out[name + 'h'] = base[name].map((f) => f.clone().tint(0xffffff, 0.85));
  }
  return out;
}

// ---------- treads ----------

function drawTracks(step: number): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  // Track belt with slanted ends
  p.poly([[26, 48], [78, 48], [84, 53], [84, 58], [79, 63], [25, 63], [20, 58], [20, 53]], TRACK);
  // inner belt shadow strip
  p.rect(24, 51, 56, 8, TRACK[0]);
  // tread lugs top and bottom, shifted by the rolling step
  for (let i = 0; i < 12; i++) {
    const x = 25 + ((i * 5 + step) % 58);
    p.rect(x, 47, 3, 2, TRACK[3]);
    p.rect(x, 58, 3, 3, TRACK[4]);
    p.px(x, 59, TRACK[1]);
  }
  // road wheels (large and clear below the hull)
  const centers = [29, 40, 51, 62, 73];
  for (const cx of centers) {
    p.ellipse(cx, 56, 5.4, 5.4, [OL, 0x161a22, 0x262e3a, 0x3a4656]);
    p.ellipse(cx, 56, 4.2, 4.2, STEEL, { dither: false });
    // rotating hub marks
    const a = ((step % 4) * Math.PI) / 8;
    p.px(cx + Math.cos(a) * 2.6, 56 + Math.sin(a) * 2.6, STEEL[4]);
    p.px(cx - Math.cos(a) * 2.6, 56 - Math.sin(a) * 2.6, STEEL[1]);
    p.ellipse(cx, 56, 1.8, 1.8, GOLD, { dither: false });
    p.px(cx, 56, GOLD[4]);
  }
  return p.outline(OL);
}

// ---------- hull ----------

function drawHull(dmg: number): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  const crease = dmg >= 2 ? CREAM_DK : CREAM;
  // armoured cream hull: sloped front and rear, fills the hitbox lower body
  p.poly([[27, 29], [75, 29], [81, 33], [82, 47], [78, 52], [26, 52], [22, 47], [22, 34]], crease);
  // lit top bevel and front slope
  p.line(28, 29, 75, 29, crease[4]);
  p.line(75, 29, 80, 33, crease[4]);
  p.line(27, 30, 24, 34, crease[3]);
  // lower shade band
  p.poly([[26, 49], [80, 49], [78, 52], [26, 52]], crease, { shade: 1 });
  // gold trim band along the lower hull, with a bright top edge
  p.poly([[24, 45], [81, 45], [82, 48], [23, 48]], GOLD);
  p.line(24, 45, 80, 45, GOLD[4]);
  p.line(24, 48, 80, 48, GOLD[0]);
  // horizontal armor panel seams and rivets
  p.line(48, 30, 48, 44, crease[1]);
  p.line(66, 30, 66, 44, crease[1]);
  p.line(34, 30, 34, 44, crease[1]);
  for (const [rx, ry] of [[29, 33], [40, 33], [55, 33], [63, 33], [72, 33], [29, 42], [40, 42], [55, 42], [63, 42], [72, 42]]) {
    p.px(rx, ry, GOLD[4]);
    p.px(rx + 1, ry, GOLD[2]);
    p.px(rx + 1, ry + 1, crease[0]);
  }
  // gold shell crest plate on the hull side
  p.poly([[52, 35], [60, 33], [64, 38], [60, 44], [52, 43], [48, 39]], GOLD, { shade: 3 });
  p.line(52, 35, 60, 33, GOLD[4]);
  p.line(50, 40, 61, 40, GOLD[1]);
  p.px(56, 38, GOLD[4]);
  // front glacis plate details and the neck port the turtle head comes out of
  p.line(67, 30, 67, 35, crease[1]);
  p.line(67, 35, 76, 35, crease[1]);
  p.px(69, 32, GOLD[2]);
  p.px(70, 32, GOLD[2]);
  p.ellipse(75, 39, 5.2, 5.2, GOLD, { dither: false });
  p.ellipse(75, 39, 3.8, 3.8, [OL, 0x161a22, 0x262c38, 0x3a4454], { dither: false });
  // front machine-gun port and short barrel at y ~ 0.8 units (row 51)
  p.box(73, 47, 9, 5, RAMPS.gunmetal);
  p.rect(81, 48, 7, 3, RAMPS.gunmetal[2]);
  p.rect(82, 48, 6, 1, RAMPS.gunmetal[4]);
  p.rect(87, 48, 1, 3, OL);
  // rear exhaust / vent
  p.rect(24, 41, 5, 3, RAMPS.gunmetal[1]);
  p.px(25, 42, RAMPS.gunmetal[3]);
  p.px(27, 42, RAMPS.gunmetal[3]);

  if (dmg >= 1) {
    // cracks on the flank and scorch marks
    p.line(57, 31, 54, 37, OL);
    p.line(54, 37, 57, 42, OL);
    p.line(54, 37, 50, 36, OL);
    p.line(68, 43, 73, 46, OL);
    p.line(73, 46, 72, 50, OL);
    p.ellipse(62, 46, 6, 3, SCORCH, { dither: true });
    p.ellipse(30, 38, 5, 3.5, SCORCH, { dither: true });
    p.px(58, 44, RUST[3]);
    p.px(59, 45, RUST[2]);
    p.px(31, 37, RUST[3]);
  }
  if (dmg >= 2) {
    // broken plate on the rear flank, dark interior showing
    p.poly([[25, 36], [34, 34], [37, 39], [33, 45], [26, 43]], RUST);
    p.poly([[27, 37], [32, 36], [34, 39], [31, 43], [27, 42]], [OL, 0x1a1418, 0x2a1c18]);
    p.line(34, 34, 37, 39, GOLD[4]);
    p.line(37, 39, 33, 45, RUST[0]);
    // extra scorch and torn front trim
    p.ellipse(68, 45, 6, 2.4, SCORCH, { dither: true });
    p.rect(70, 46, 6, 1, RUST[1]);
    p.px(44, 47, OL);
    p.px(45, 48, OL);
  }
  return p.outline(OL);
}

// ---------- shell turret ----------

/** Shell dome: half ellipse on the hull. */
const DOME_X = 45, DOME_BASE = 45, DOME_RX = 23, DOME_RY = 31;
/** Plate size on the unrolled dome, in pixels, and the seam width. */
const PLATE = 10.5;

/** Nearest hexagon centre on the unrolled dome: cell id, and distance to the closest seam. */
function plateAt(u: number, v: number): { id: number; edge: number; du: number; dv: number } {
  const rowH = PLATE * 0.87;
  let d1 = Infinity, d2 = Infinity, id = 0, du = 0, dv = 0;
  const r0 = Math.round(v / rowH);
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    const off = r & 1 ? PLATE / 2 : 0;
    const c0 = Math.round((u - off) / PLATE);
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const x = u - (c * PLATE + off), y = v - r * rowH;
      const d = Math.hypot(x, y);
      if (d < d1) { d2 = d1; d1 = d; id = r * 17 + c; du = x; dv = y; }
      else if (d < d2) d2 = d;
    }
  }
  return { id, edge: d2 - d1, du, dv };
}

function drawShell(dmg: number): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  for (let y = DOME_BASE - DOME_RY; y < DOME_BASE; y++) {
    for (let x = DOME_X - DOME_RX; x <= DOME_X + DOME_RX; x++) {
      const nx = (x + 0.5 - DOME_X) / DOME_RX;
      const ny = (y + 0.5 - DOME_BASE) / DOME_RY;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      // unroll the dome, so plates shrink toward its edge and the shell looks round
      const plate = plateAt(Math.asin(nx) * DOME_RX, (Math.asin(-ny) * DOME_RY) * 0.8 - 8);
      const light = nx * 0.35 - ny * 0.7 + nz * 0.6;
      if (plate.edge < 1.9) {
        p.px(x, y, light > 0.85 ? JADE[1] : JADE[0]);
        continue;
      }
      let shade = light < 0.42 ? 1 : light < 0.8 ? 2 : 3;
      // each plate is a raised pad: lit on the upper front side, dark on the lower back side
      if (plate.edge < 4.2) shade += plate.du * 0.35 + plate.dv * 0.75 > 1.2 ? 1 : plate.dv < -1.5 ? -1 : 0;
      if (dmg >= 1 && ((plate.id % 5) + 5) % 5 === 1) shade -= 1;
      p.px(x, y, JADE[Math.max(1, Math.min(4, shade))]);
    }
  }
  // rim light along the top front edge
  for (let a = 25; a < 80; a++) {
    const t = (a * Math.PI) / 180;
    p.px(DOME_X + Math.cos(t) * (DOME_RX - 1), DOME_BASE - Math.sin(t) * (DOME_RY - 1), JADE_RIM);
  }
  // the shell rim: a row of thick gold plates, wider than the dome
  for (let i = 0; i < 7; i++) {
    const x = 19 + i * 7.4;
    p.poly([[x, 41], [x + 6.6, 41], [x + 7.4, 47], [x - 0.8, 47]], GOLD);
    p.line(x + 6.8, 41, x + 7.4, 46, GOLD[0]);
  }
  if (dmg >= 1) {
    for (const pts of [[52, 20, 56, 26], [56, 26, 52, 32], [56, 26, 63, 29], [29, 30, 33, 35], [33, 35, 30, 40]]) {
      p.line(pts[0], pts[1], pts[2], pts[3], OL);
      p.line(pts[0] + 1, pts[1], pts[2] + 1, pts[3], JADE[4]);
    }
    p.rect(41, 41, 7, 6, SCORCH[1]);
    p.line(41, 41, 47, 41, SCORCH[4]);
  }
  if (dmg >= 2) {
    // a plate is gone: dark inside, hot edge
    p.poly([[49, 21], [58, 20], [64, 26], [60, 34], [52, 35], [47, 28]], RUST);
    p.poly([[50, 23], [57, 22], [61, 27], [58, 32], [53, 33], [49, 28]], [OL, 0x140e14, 0x24161a]);
  }

  // open hatch: dark opening, gold rim, lid tipped back
  p.poly([[29, 11], [33, 6], [38, 13], [36, 17]], CREAM);
  p.line(29, 11, 33, 6, CREAM[4]);
  p.ellipse(VEHICLE_HATCH_PX, 16, 9.5, 4, GOLD, { dither: false });
  p.ellipse(VEHICLE_HATCH_PX, 16, 7.5, 2.4, [OL, 0x0c0810, 0x18101c], { dither: false });
  return p.outline(OL);
}

// ---------- turtle head / cannon ----------

/**
 * The turtle head with the cannon barrel in its mouth, drawn once in its own axes:
 * a = along the neck toward the mouth, b = toward the top of the head. Pointing up turns the axes, not the light.
 */
function drawHead(up: boolean): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  const at = (a: number, b: number): [number, number] => (up ? [66 - b, 43 - a] : [70 + a, 41 - b]);
  const oval = (a: number, b: number, ra: number, rb: number, ramp: Ramp, dither = false): void => {
    const [x, y] = at(a, b);
    p.ellipse(x, y, up ? rb : ra, up ? ra : rb, ramp, { dither });
  };
  const shape = (pts: [number, number][], ramp: Ramp, shade?: number): void => {
    p.poly(pts.map(([a, b]) => at(a, b)), ramp, shade === undefined ? {} : { shade });
  };
  const stroke = (a0: number, b0: number, a1: number, b1: number, color: number): void => {
    const [x0, y0] = at(a0, b0);
    const [x1, y1] = at(a1, b1);
    p.line(x0, y0, x1, y1, color);
  };
  // neck with skin folds, coming out of a steel collar
  const [nx0, ny0] = at(-4, -1);
  const [nx1, ny1] = at(13, 0);
  p.capsule(nx0, ny0, nx1, ny1, 6.5, 6, TURTLE_DK, { dither: false });
  for (const a of [4, 7, 10]) stroke(a, 5, a - 1, -5, TURTLE_DK[0]);
  oval(0, -1, 3, 7.5, STEEL);
  // cannon barrel out of the mouth: thick steel with a wide muzzle ring
  shape([[22, 2], [30, 2], [30, -5], [22, -5]], STEEL);
  shape([[28, 3.5], [32, 3.5], [32, -6], [28, -6]], STEEL);
  stroke(32, 1, 32, -4, OL);
  // skull: broad, round and blunt
  oval(18, 2, 9.5, 9, TURTLE);
  shape([[21, 9], [26, 7], [29, 3], [28, 0.5], [18, 0.5], [18, 8]], TURTLE); // short blunt snout, hooked over the barrel
  shape([[25, 2.5], [29, 2.5], [28.5, -1.5], [27, 0.5], [25, 0.5]], BEAK, 3);
  shape([[14, -3], [26, -4.5], [25, -7.5], [16, -7.5]], TURTLE_DK, 2); // jaw under the barrel
  stroke(15, -2, 27, -3, OL);
  // cream cheek stripe, like a pond turtle
  shape([[10, 0], [18, -1.5], [18, -3.5], [11, -4]], BEAK, 3);
  // eye under a heavy angry brow
  shape([[17, 6], [23, 6], [23, 2], [17, 2]], [0xf6f2e2], 0);
  shape([[20, 5], [23, 5], [23, 2], [20, 2]], [OL], 0);
  shape([[14, 9.5], [18, 9], [25, 5.5], [25, 3.8], [16, 7]], TURTLE_DK, 1);
  stroke(15, 9, 24, 6, TURTLE[4]);
  stroke(27, 5, 27, 5, TURTLE_DK[0]);
  return p.outline(OL);
}

// ---------- damage fx, flash, arrow ----------

function drawBurnFrame(f: number): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  // small flame flicker from the broken plate
  const lift = [0, -1, -2, -1][f % 4];
  // small flame from the broken shell plate
  p.poly([[55, 21], [56, 16 + lift], [58, 18 + lift], [59, 13 + lift], [61, 17 + lift], [63, 16 + lift], [64, 21], [61, 24], [57, 24]], FIRE);
  p.poly([[57, 21], [58, 17 + lift], [60, 18 + lift], [61, 15 + lift], [62, 21], [60, 23], [58, 23]], FIRE, { shade: 4 });
  p.ellipse(59, 21 + lift * 0.5, 1.4, 1.8, [0xfff4a0]);
  // smoke wisp drifting up-right
  const sx = 64 + (f % 3) * 2;
  const sy = 13 - f * 2;
  p.ellipse(sx, sy, 3.2, 2.4, SMOKE, { dither: true });
  p.ellipse(sx + 2, sy - 4, 2.6, 2.0, SMOKE, { dither: true });
  p.px(sx + 1, sy + 1, SMOKE[4]);
  p.px(sx, sy - 2, SMOKE[3]);
  // tiny ember on the hull crack
  p.px(58, 43 + (f % 2), FIRE[3]);
  p.px(59, 42 - (f % 2), FIRE[4]);
  p.px(60, 44, FIRE[2]);
  return p;
}

function flashFrame(f: number): Pix {
  const p = new Pix(24, 24);
  const star = (r1: number, r2: number, n: number, ramp: Ramp, shade: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? r1 : r2;
      const a = (i * Math.PI) / n + 0.25;
      pts.push([12 + Math.cos(a) * r, 12 + Math.sin(a) * r]);
    }
    p.poly(pts, ramp, { shade });
  };
  if (f === 0) {
    star(10, 4, 6, FIRE, 4);
    p.ellipse(12, 12, 4, 4, [0xfff4a0]);
  } else if (f === 1) {
    star(8, 3, 7, FIRE, 3);
    p.ellipse(12, 12, 3, 3, FIRE);
    p.ellipse(12, 12, 1.4, 1.4, [0xfff4a0]);
  } else {
    star(5, 2, 6, FIRE, 2);
    p.ellipse(12, 12, 2.5, 2.5, SMOKE);
    p.px(12, 12, FIRE[3]);
  }
  return p.outline(0x4a1a10);
}

function arrowFrame(): Pix {
  const p = new Pix(11, 12);
  // solid gold up-arrow: wide head over a thick shaft
  p.poly([[5.5, 0], [10.5, 6], [7.5, 6], [7.5, 11], [3.5, 11], [3.5, 6], [0.5, 6]], GOLD);
  p.line(5, 1, 2, 6, GOLD[4]);
  p.px(5, 7, GOLD[4]);
  p.px(5, 8, GOLD[4]);
  return p.outline(OL);
}

// ---------- sheet builders ----------

export function buildVehicleTrackFrames(): Record<string, Pix[]> {
  const roll = [0, 1, 2, 3].map((f) => drawTracks(f));
  return withHitVariants({ roll, still: [roll[0]] });
}

export function buildVehicleHullFrames(): Record<string, Pix[]> {
  return withHitVariants({ ok: [drawHull(0)], dmg: [drawHull(1)], crit: [drawHull(2)] });
}

export function buildVehicleShellFrames(): Record<string, Pix[]> {
  return withHitVariants({ ok: [drawShell(0)], dmg: [drawShell(1)], crit: [drawShell(2)] });
}

export function buildVehicleHeadFrames(): Record<string, Pix[]> {
  return withHitVariants({ forward: [drawHead(false)], up: [drawHead(true)] });
}

export function buildVehicleFxFrames(): Record<string, Pix[]> {
  return { burn: [0, 1, 2, 3].map(drawBurnFrame) };
}

export function buildVehicleFlashFrames(): Record<string, Pix[]> {
  return { flash: [0, 1, 2].map(flashFrame) };
}

export function buildVehicleArrowFrames(): Record<string, Pix[]> {
  return { arrow: [arrowFrame()] };
}

/** Composite contact-sheet helper: every tank state assembled in one 120x88 frame. */
export function buildVehicleCompositeFrames(): Record<string, Pix[]> {
  const W2 = 120, H2 = 88;
  const build = (opts: { hp?: number; aimUp?: boolean; flash?: number; empty?: boolean; cursor?: number; hero?: HeroId }) => {
    const outPix = new Pix(W2, H2);
    const ox = 60 - VEHICLE_ORIGIN_X;
    const oy = H2 - VEHICLE_FRAME_H;
    const hp = opts.hp ?? 8;
    const dmg = hp <= 2 ? 2 : hp <= 5 ? 1 : 0;
    if (opts.hero) {
      // hero torso behind the tank, raised to the hatch (same offsets as the renderer)
      const torso = buildHeroTorsoIdle(opts.hero);
      const px = Math.round(60 + VEHICLE_HEAD_DX * 16 - 32);
      const py = Math.round(H2 - 56 - VEHICLE_DRIVE_RAISE * 16);
      blitTopRows(outPix, torso, px, py, 28);
    }
    const layers: [Pix, number, number][] = [
      [drawTracks(0), ox, oy],
      [drawHull(dmg), ox, oy],
      [drawShell(dmg), ox, oy],
    ];
    layers.push([opts.aimUp ? drawHead(true) : drawHead(false), ox, oy]);
    if (dmg === 2) layers.push([drawBurnFrame(opts.cursor ?? 0), ox, oy]);
    if (opts.flash !== undefined) {
      const fl = flashFrame(opts.flash);
      const fx = opts.aimUp ? ox + 67 - 12 : ox + 102 - 12;
      const fy = opts.aimUp ? oy + 11 - 12 : oy + 42 - 12;
      layers.push([fl, fx, fy]);
    }
    for (const [l, x, y] of layers) outPix.blit(l, x, y);
    if (opts.empty) {
      const arrow = arrowFrame();
      outPix.blit(arrow, Math.round(ox + VEHICLE_HATCH_PX - 5), oy - 3);
    }
    return outPix;
  };
  return {
    empty: [build({ empty: true })],
    hp8: [build({})],
    hp5: [build({ hp: 5 })],
    hp2: [build({ hp: 2, cursor: 0 })],
    hp2b: [build({ hp: 2, cursor: 2 })],
    aimUp: [build({ aimUp: true })],
    flashMG: [build({ flash: 0 })],
    flashCannon: [build({ flash: 1 })],
  };
}

function blitTopRows(dst: Pix, src: Pix, dx: number, dy: number, rows: number): void {
  const tmp = new Pix(src.w, src.h);
  for (let y = 0; y < Math.min(rows, src.h); y++) {
    for (let x = 0; x < src.w; x++) {
      const [r, g, b, a] = src.get(x, y);
      if (a > 0) tmp.px(x, y, ((r << 16) | (g << 8) | b), a);
    }
  }
  dst.blit(tmp, dx, dy);
}

function buildHeroTorsoIdle(hero: HeroId): Pix {
  const frames = buildPlayerTorsoFrames(hero);
  return frames.idle[0];
}

/** Contact-sheet lineup: each hero's head in the hatch next to a soldier for scale. */
export function buildVehicleShowcaseFrames(): Record<string, Pix[]> {
  const W = 460, H = 96;
  const p = new Pix(W, H);
  const groundY = 88;
  const tankOriginX = 62;
  const tankOriginY = groundY;
  // soldier for scale at the far left
  const soldier = buildSoldierFrames();
  const sframe = soldier.idle?.[0] ?? Object.values(soldier)[0][0];
  p.blit(sframe, 0, groundY - 52);
  HERO_IDS.forEach((hero, i) => {
    const bx = i * 148;
    const ox = bx + tankOriginX - VEHICLE_ORIGIN_X;
    const oy = tankOriginY - 64;
    // hero torso behind the tank, raised; clip below the hatch line like the renderer
    const torso = buildHeroTorsoIdle(hero);
    const px = Math.round(bx + tankOriginX + VEHICLE_HEAD_DX * 16 - 32);
    const py = Math.round(tankOriginY - 56 - VEHICLE_DRIVE_RAISE * 16);
    blitTopRows(p, torso, px, py, 28);
    p.blit(drawTracks(0), ox, oy);
    p.blit(drawHull(0), ox, oy);
    p.blit(drawShell(0), ox, oy);
    p.blit(drawHead(false), ox, oy);
  });
  return { lineup: [p] };
}
