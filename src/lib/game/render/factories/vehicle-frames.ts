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
const JADE_DARK = 0x081a18;
const CREAM: Ramp = [0x46382c, 0x746046, 0xa68c5e, 0xd2b886, 0xf4e6c0];
const CREAM_DK: Ramp = [0x30261e, 0x544434, 0x7e6a48, 0xa68c5e, 0xc8b07e];
const GOLD: Ramp = [0x5e4010, 0x8e6c1c, 0xbe983a, 0xe6c462, 0xfff0a0];
const TRACK: Ramp = [0x12141c, 0x20232e, 0x323846, 0x4a5264, 0x687288];
const STEEL: Ramp = [0x1a202c, 0x2e3848, 0x505e72, 0x8292a6, 0xc0ccd8];
const TURTLE: Ramp = [0x163426, 0x285a3e, 0x408654, 0x6aae6e, 0xaee098];
const TURTLE_DK: Ramp = [0x0e241a, 0x1c3e2a, 0x2e5e3a, 0x467a4c, 0x6a9a64];
const BEAK: Ramp = [0x46361a, 0x806428, 0xb8943a, 0xe2c870, 0xfff4c4];
const MOUTH: Ramp = [0x0c060e, 0x22101a, 0x3e1a24, 0x6a2c30, 0x943c3a];
const RUST: Ramp = [0x341a22, 0x5c2820, 0x8e4222, 0xbc6a2c, 0xe0a24a];
const SMOKE: Ramp = [0x1c1e28, 0x32343e, 0x4e5260, 0x767c8a, 0xaeb4c0];
const FIRE: Ramp = RAMPS.fire;
const SCORCH: Ramp = [0x100c12, 0x1e1618, 0x30221e, 0x44301f, 0x5c4026];

function insidePoly(px: number, py: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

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

function drawShell(dmg: number): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  // dome mask
  const mask = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  mask.ellipse(45, 30, 21.5, 17, JADE, { dither: false });
  // clip the bottom slightly so the dome sits flat on the hull
  for (let y = 47; y < VEHICLE_FRAME_H; y++) for (let x = 0; x < VEHICLE_FRAME_W; x++) mask.px(x, y, 0, 0);
  // dark seam base
  for (let y = 10; y < 48; y++) for (let x = 20; x < 72; x++) {
    if (mask.get(x, y)[3] === 0) continue;
    p.px(x, y, JADE_DARK);
  }
  // hex plate grid (clear hexagon pattern, faceted with the shared upper-front light)
  const R = 4.6;
  const rowH = R * 1.5;
  const colW = Math.sqrt(3) * R;
  for (let row = 0; row < 7; row++) {
    const cy = 13 + row * rowH;
    for (let col = 0; col < 6; col++) {
      const cx = 22 + col * colW + (row % 2 ? colW / 2 : 0);
      const pts: [number, number][] = [];
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 180) * (30 + k * 60);
        pts.push([cx + Math.cos(a) * (R - 0.45), cy + Math.sin(a) * (R - 0.45)]);
      }
      // quick reject cells outside the dome
      if (mask.get(Math.floor(cx), Math.floor(cy))[3] === 0) continue;
      for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
        for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
          if (mask.get(x, y)[3] === 0) continue;
          if (!insidePoly(x + 0.5, y + 0.5, pts)) continue;
          const dx = (x + 0.5 - cx) / R;
          const dy = (y + 0.5 - cy) / R;
          const nz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
          const dot = Math.max(0, dx * 0.35 + dy * -0.75 + nz * 0.55);
          const idx = Math.max(1, Math.min(4, Math.floor((0.2 + 0.85 * dot) * JADE.length)));
          // damage darkens some plates
          let color = JADE[idx];
          if (dmg >= 1 && ((row * 3 + col) % 7 === 0)) color = JADE[Math.max(1, idx - 2)];
          p.px(x, y, color);
        }
      }
    }
  }
  // bright rim light along the upper-left dome edge, dark rim on the lower-right
  for (let y = 10; y < 47; y++) {
    for (let x = 21; x < 70; x++) {
      if (mask.get(x, y)[3] === 0) continue;
      const up = mask.get(x, y - 1)[3] === 0;
      const left = mask.get(x - 1, y)[3] === 0;
      const right = mask.get(x + 1, y)[3] === 0;
      const down = mask.get(x, y + 1)[3] === 0;
      if ((up || left) && y < 37) p.px(x, y, JADE_RIM);
      else if ((right || down) && y > 28) p.px(x, y, JADE_DARK);
    }
  }
  // gold band at the rim where the shell meets the hull
  for (let x = 26; x <= 64; x++) {
    const t = (x - 26) / 38;
    const y = Math.round(45 + Math.sin(t * Math.PI) * 1.5);
    p.px(x, y, GOLD[3]);
    p.px(x, y - 1, GOLD[4]);
    p.px(x, y + 1, GOLD[1]);
  }
  if (dmg >= 1) {
    // cracks across hex plates and scorch patches
    p.line(52, 21, 57, 27, OL);
    p.line(57, 27, 53, 33, OL);
    p.line(57, 27, 63, 28, OL);
    p.px(53, 21, JADE[4]);
    p.px(56, 28, JADE[4]);
    p.px(52, 33, JADE[3]);
    p.px(64, 28, JADE[4]);
    p.ellipse(58, 30, 6.5, 5, SCORCH, { dither: true });
    p.ellipse(31, 36, 5.5, 4, SCORCH, { dither: true });
    p.px(54, 30, RUST[3]);
    p.px(55, 31, RUST[2]);
    p.px(61, 25, OL);
  }
  if (dmg >= 2) {
    // broken plate: a jagged hole showing dark inner shell and rust
    p.poly([[49, 21], [58, 19], [63, 24], [60, 32], [53, 33], [48, 28]], RUST);
    p.poly([[51, 23], [57, 22], [60, 25], [58, 30], [54, 31], [50, 27]], [OL, 0x140e14, 0x24161a, 0x3a2220, 0x4e2c22]);
    p.line(58, 19, 63, 24, JADE_RIM);
    p.line(63, 24, 60, 32, RUST[0]);
    p.line(49, 21, 48, 28, JADE[4]);
    p.ellipse(38, 27, 5, 3, SCORCH, { dither: true });
  }

  // open hatch: dark opening with a gold-trimmed rim and a raised lid at the back
  p.poly([[31, 10], [38, 7], [43, 11], [36, 14]], CREAM_DK);
  p.line(31, 10, 38, 7, GOLD[4]);
  p.line(38, 7, 43, 11, GOLD[3]);
  p.px(35, 10, GOLD[2]);
  p.ellipse(VEHICLE_HATCH_PX, 16, 9.5, 4.4, GOLD, { dither: false });
  p.ellipse(VEHICLE_HATCH_PX, 16, 8.2, 3.2, [OL, 0x0c0810, 0x18101c, 0x261a2a], { dither: false });
  p.ellipse(VEHICLE_HATCH_PX, 16.6, 6.4, 2.0, [OL, 0x08060c, 0x100a16], { dither: false });

  return p.outline(OL);
}

// ---------- turtle head / cannon ----------

function drawHeadForward(): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  // neck from the shell front to the head, with a gold collar ring
  p.capsule(66, 39, 80, 40, 6.6, 5.8, TURTLE);
  p.ellipse(69, 39.5, 4.2, 5.6, GOLD, { dither: false });
  p.px(68, 37, GOLD[4]);
  p.px(69, 36, GOLD[4]);
  // head
  p.ellipse(88, 39.5, 9.2, 8.0, TURTLE);
  // darker lower jaw / cheek shade
  p.ellipse(87, 43.5, 7.2, 3.2, TURTLE_DK, { dither: true });
  // brow ridge
  p.poly([[82, 33], [90, 32], [96, 35], [95, 37], [88, 35], [83, 36]], TURTLE_DK);
  p.line(83, 33, 90, 32, TURTLE[4]);
  p.px(91, 33, TURTLE_DK[0]);
  // eye: white with a dark pupil looking forward
  p.rect(88, 36, 4, 3, 0xf4f0e0);
  p.rect(90, 36, 2, 3, OL);
  p.px(90, 36, 0xffffff);
  p.px(87, 36, TURTLE_DK[1]);
  // nostril
  p.px(97, 36, TURTLE_DK[0]);
  // open beak: upper and lower halves around a dark mouth
  p.poly([[94, 38], [102, 39], [103, 41], [96, 41], [93, 40]], BEAK);
  p.line(95, 38, 102, 39, BEAK[4]);
  p.poly([[92, 44], [99, 43], [101, 44], [99, 47], [93, 46]], BEAK);
  p.line(93, 46, 99, 47, BEAK[2]);
  p.poly([[94, 41], [102, 41], [100, 44], [93, 44]], MOUTH);
  p.px(97, 42, MOUTH[3]);
  // small neck scale plates
  p.px(74, 35, TURTLE[4]);
  p.px(78, 35, TURTLE_DK[0]);
  p.px(74, 44, TURTLE_DK[0]);
  return p.outline(OL);
}

function drawHeadUp(): Pix {
  const p = new Pix(VEHICLE_FRAME_W, VEHICLE_FRAME_H);
  // neck rising from the turret front, with a gold collar
  p.capsule(62, 35, 57, 21, 6.0, 5.2, TURTLE);
  p.ellipse(60, 29, 5.0, 3.4, GOLD, { dither: false });
  p.px(59, 27, GOLD[4]);
  // head pointing up, mouth at rows 4..10 (about 3.3 units above the tank bottom)
  p.ellipse(55, 15, 8.2, 8.8, TURTLE);
  p.ellipse(57.5, 16, 5.4, 6.2, TURTLE_DK, { dither: true });
  // brow and eye on the side
  p.poly([[47, 13], [53, 9], [54, 12], [50, 15], [47, 15]], TURTLE_DK);
  p.line(47, 13, 53, 9, TURTLE[4]);
  p.rect(48, 16, 5, 4, 0xf4f0e0);
  p.rect(50, 17, 3, 3, OL);
  p.px(50, 16, 0xffffff);
  p.px(51, 19, 0xffffff);
  // upward open beak (short and broad, so it reads as a turtle beak, not ears)
  p.poly([[49, 9], [50, 5], [54, 4], [55, 8], [54, 10]], BEAK);
  p.poly([[56, 10], [57, 6], [60, 6], [61, 10], [58, 12]], BEAK);
  p.poly([[52, 8], [54, 5], [57, 5], [58, 10], [54, 9]], MOUTH);
  p.line(55, 11, 61, 10, BEAK[2]);
  p.px(52, 5, BEAK[4]);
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
  return withHitVariants({ forward: [drawHeadForward()], up: [drawHeadUp()] });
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
    layers.push([opts.aimUp ? drawHeadUp() : drawHeadForward(), ox, oy]);
    if (dmg === 2) layers.push([drawBurnFrame(opts.cursor ?? 0), ox, oy]);
    if (opts.flash !== undefined) {
      const fl = flashFrame(opts.flash);
      const fx = opts.aimUp ? ox + 54 - 12 : ox + 99 - 12;
      const fy = opts.aimUp ? oy + 9 - 12 : oy + 41 - 12;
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
    p.blit(drawHeadForward(), ox, oy);
  });
  return { lineup: [p] };
}
