// CAPUNG: the flying dragonfly gunship boss. Pure pixel code: no three, no DOM.
// Frame 104x56 px (about 6.5 x 3.5 units at 16 px per unit), authored facing RIGHT.
// Bottom-centre is the hitbox bottom-centre (5 x 2 units covers thorax and cockpit).
// Warm rust/orange armour with teal trim and bright rim pixels, readable against the night snow sky.

import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

export const CAPUNG_FW = 104;
export const CAPUNG_FH = 56;

export const CAPUNG_DIE_MS = 2200;
export const CAPUNG_BLINK_MS = 260;
/** Time from death start to the ground crash (ms). */
export const CAPUNG_CRASH_MS = 1650;

const OL = 0x120c14;

const RUST: Ramp = [0x38140a, 0x76280c, 0xbc4a12, 0xee7a1c, 0xffc258];
const RUST_DK: Ramp = [0x240e0a, 0x4a1c0c, 0x7a3214, 0xa85420, 0xd87c38];
const RUST_COOL: Ramp = [0x2c1010, 0x5a2210, 0x963a14, 0xcc6020, 0xf29a44];
const TEAL: Ramp = [0x08282e, 0x0e4c54, 0x167e86, 0x28aeb2, 0x7ee8dc];
const TEAL_DK: Ramp = [0x061a20, 0x0a343c, 0x0e5660, 0x187c84, 0x36a8a8];
const GLASS: Ramp = [0x061c2a, 0x0c3c54, 0x126c84, 0x2aa8b8, 0x96f0f4];
const GLASS_DK: Ramp = [0x041218, 0x082834, 0x0c4454, 0x166e7a, 0x2c9ea4];
const GUN: Ramp = RAMPS.gunmetal;
const GUN_DK: Ramp = [OL, 0x14161e, 0x242838, 0x3a4254, 0x5a6478];
const FIRE: Ramp = RAMPS.fire;
const RED: Ramp = RAMPS.redGlow;
const SMOKE: Ramp = [0x3a4052, 0x5c6478, 0x868fa4, 0xb8c0d0, 0xe8eef4];
const GOLD: Ramp = [0x7a3a08, 0xc07012, 0xf0a820, 0xffdc60, 0xfff8c0];
const RIM_HI = 0xffe8a8;
const TEAL_HI = 0xd8fff8;
const WHITE = 0xf4f8fa;

interface CapungPose {
  rotor: number;
  tailRotor: number;
  bodyDy: number;
  bodyDx: number;
  aimGlow: number;
  bayOpen: number;
  bayFlash: number;
  flare: number;
  muzzle: number;
  dead: boolean;
  vent: number;
}

const IDLE: CapungPose = {
  rotor: 0, tailRotor: 0, bodyDy: 0, bodyDx: 0,
  aimGlow: 0, bayOpen: 0, bayFlash: 0, flare: 0, muzzle: 0, dead: false, vent: 0,
};

/** Translucent rotor blur: ellipse of alpha streaks plus a bright turning blade. */
function rotorBlur(
  p: Pix, cx: number, cy: number, rx: number, ry: number,
  phase: number, bladeRamp: Ramp, alphaScale = 1,
): void {
  for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
    for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
      if (x < 3 || y < 3 || x > CAPUNG_FW - 4 || y > CAPUNG_FH - 4) continue;
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      // shimmering bands that move with the rotor phase
      const band = ((x + y * 2 + phase * 3) % 7 + 7) % 7;
      if (band > 4) continue;
      const a = Math.round((d2 > 0.7 ? 55 : 105 - band * 8) * alphaScale);
      p.px(x, y, band < 2 ? bladeRamp[4] : band < 4 ? bladeRamp[3] : bladeRamp[2], a);
    }
  }
  // bright leading blade at a rotating angle
  const ang = (phase / 4) * Math.PI * 2 + 0.25;
  const dx = Math.cos(ang) * rx * 0.92;
  const dy = Math.sin(ang) * ry * 0.92;
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))) * 2;
  for (let i = -steps; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(cx + dx * t);
    const y = Math.round(cy + dy * t);
    if (x < 3 || y < 3 || x > CAPUNG_FW - 4 || y > CAPUNG_FH - 4) continue;
    p.px(x, y, bladeRamp[4], 230);
    if (Math.abs(t) < 0.55) p.px(x, y + 1, bladeRamp[3], 210);
  }
  // hub glow
  p.ellipse(cx, cy, 2.2, 2.0, TEAL);
  p.px(Math.round(cx - 0.5), Math.round(cy - 1), TEAL_HI);
}

function drawCapungPose(q: CapungPose, dmg: 0 | 1 | 2): Pix {
  const p = new Pix(CAPUNG_FW, CAPUNG_FH);
  const dy = Math.round(q.bodyDy);
  const dx = Math.round(q.bodyDx);

  // ---- rotor wings (far behind the body) ---------------------------------
  // rear pair and front pair, each a wide translucent dragonfly wing blur
  rotorBlur(p, 31 + dx, 15 + dy, 23, 5.5, q.rotor, TEAL_DK);
  rotorBlur(p, 68 + dx, 12 + dy, 25, 6, (q.rotor + 2) % 4, TEAL);
  // structural wing spars over the blur
  p.line(13 + dx, 16 + dy, 49 + dx, 13 + dy, TEAL[4]);
  p.line(13 + dx, 17 + dy, 49 + dx, 14 + dy, TEAL[2]);
  p.line(44 + dx, 10 + dy, 91 + dx, 9 + dy, TEAL[4]);
  p.line(44 + dx, 11 + dy, 91 + dx, 10 + dy, TEAL[2]);
  // wing-root armoured elbows
  p.ellipse(45 + dx, 17 + dy, 5.5, 4.2, RUST_DK);
  p.ellipse(44 + dx, 16 + dy, 3.2, 2.4, TEAL_DK);
  p.px(42 + dx, 15 + dy, TEAL_HI);
  p.ellipse(66 + dx, 16 + dy, 4.8, 3.8, RUST_DK);
  p.ellipse(65 + dx, 15 + dy, 2.8, 2.0, TEAL_DK);
  p.px(63 + dx, 14 + dy, TEAL_HI);

  // ---- tail boom and tail rotor ------------------------------------------
  // vertical tail fan at the very back
  rotorBlur(p, 9 + dx, 40 + dy, 4.5, 9.5, q.tailRotor, TEAL_DK, 0.95);
  // segmented boom: tapering armoured tube from thorax to tail tip
  p.capsule(45 + dx, 42 + dy, 15 + dx, 41 + dy, 6.4, 3.8, RUST_DK);
  p.capsule(44 + dx, 40 + dy, 17 + dx, 39.5 + dy, 3.4, 2.0, RUST);
  for (let x = 20; x <= 42; x += 6) {
    p.line(x + dx, 35 + dy, x - 1 + dx, 46 + dy, OL);
    p.line(x - 1 + dx, 36 + dy, x - 2 + dx, 45 + dy, TEAL_DK[3]);
    p.px(x - 2 + dx, 38 + dy, TEAL[4]);
  }
  // tail tip clamp
  p.ellipse(13 + dx, 41 + dy, 4.4, 5.2, RUST);
  p.ellipse(13 + dx, 41 + dy, 2.4, 3.0, TEAL_DK);
  p.px(11 + dx, 38 + dy, RIM_HI);
  // tail flare pods: dark tubes that glow for the rain warning
  for (const fx of [22, 33]) {
    p.capsule(fx + dx, 34 + dy, fx - 2 + dx, 30 + dy, 2.6, 2.0, GUN_DK);
    p.ellipse(fx - 2.5 + dx, 29.5 + dy, 1.8, 1.6, GUN);
    if (q.flare > 0) {
      const r = 1.6 + q.flare * 1.2;
      p.ellipse(fx - 2.5 + dx, 28.5 + dy, r + 1.8, r + 1.2, RED);
      p.ellipse(fx - 2.5 + dx, 28.5 + dy, r + 0.5, r, FIRE);
      p.ellipse(fx - 2.5 + dx, 28 + dy, r * 0.55, r * 0.55, GOLD);
      // upward flare flame, kept inside the frame
      const hgt = 7 + q.flare * 2.6;
      const fy0 = 29 + dy;
      p.poly([[fx - 4 + dx, fy0], [fx - 2 + dx, fy0 - hgt * 0.55], [fx - 1 + dx, fy0 - hgt], [fx + 1 + dx, fy0 - hgt * 0.5], [fx + 3 + dx, fy0]], RED, { shade: 2 });
      p.poly([[fx - 2.4 + dx, fy0], [fx - 0.6 + dx, fy0 - hgt * 0.55], [fx + 1.8 + dx, fy0]], FIRE, { shade: 3 });
      p.px(fx - 1 + dx, fy0 - hgt * 0.4, GOLD[4]);
      p.px(fx + dx, fy0 - hgt * 0.7, GOLD[4]);
    }
  }

  // ---- bomb bay under the thorax ------------------------------------------
  const bayCx = 61 + dx;
  const bayY = 47 + dy;
  if (q.bayOpen === 0) {
    // closed armoured bay doors with hazard stripes
    p.poly([[bayCx - 17, bayY - 3], [bayCx + 17, bayY - 3], [bayCx + 13, bayY + 4], [bayCx - 13, bayY + 4]], GUN_DK);
    p.line(bayCx - 16, bayY - 2, bayCx + 16, bayY - 2, GUN[3]);
    p.line(bayCx, bayY - 3, bayCx, bayY + 4, OL);
    for (let x = bayCx - 9; x <= bayCx + 7; x += 5) {
      p.line(x, bayY + 1, x + 2, bayY - 1, GOLD[3]);
    }
  }

  // ---- thorax: thick armoured body ---------------------------------------
  const thCx = 57 + dx;
  const thCy = 37 + dy;
  p.ellipse(thCx, thCy, 21, 14.5, RUST_DK);
  // layered armour shell
  p.poly([
    [thCx - 18, thCy - 2], [thCx - 10, thCy - 12], [thCx + 6, thCy - 13],
    [thCx + 18, thCy - 5], [thCx + 16, thCy + 8], [thCx + 4, thCy + 14],
    [thCx - 13, thCy + 11],
  ], RUST);
  // upper highlight band
  p.poly([
    [thCx - 15, thCy - 4], [thCx - 8, thCy - 11], [thCx + 6, thCy - 12],
    [thCx + 13, thCy - 7], [thCx + 2, thCy - 8], [thCx - 9, thCy - 6],
  ], RUST, { shade: 4 });
  // teal shoulder collar and flank panel
  p.poly([
    [thCx + 5, thCy - 12], [thCx + 15, thCy - 8], [thCx + 17, thCy + 1],
    [thCx + 10, thCy + 5], [thCx + 3, thCy - 2],
  ], TEAL_DK);
  p.line(thCx + 6, thCy - 10, thCx + 14, thCy - 6, TEAL[4]);
  p.poly([
    [thCx - 13, thCy + 2], [thCx - 4, thCy + 1], [thCx - 1, thCy + 8],
    [thCx - 9, thCy + 11], [thCx - 15, thCy + 7],
  ], TEAL_DK);
  p.line(thCx - 11, thCy + 3, thCx - 3, thCy + 2, TEAL[3]);
  // armour seams and rivets
  p.line(thCx - 16, thCy - 1, thCx + 12, thCy - 4, OL);
  p.line(thCx - 8, thCy - 9, thCx - 6, thCy + 12, OL);
  p.line(thCx + 2, thCy - 11, thCx + 5, thCy + 12, RUST_DK[1]);
  for (const [rx, ry] of [[-12, -5], [-3, -9], [8, -4], [-10, 6], [0, 7], [9, 4]]) {
    p.px(thCx + rx, thCy + ry, RIM_HI);
    p.px(thCx + rx + 1, thCy + ry + 1, RUST_DK[0]);
  }
  // vents on the flank
  for (let i = 0; i < 3; i++) {
    p.line(thCx - 3 + i * 2, thCy + 2, thCx - 1 + i * 2, thCy + 4, OL);
  }
  // bright rim along the back of the thorax
  p.line(thCx - 14, thCy - 8, thCx - 6, thCy - 12, RIM_HI);
  p.line(thCx - 6, thCy - 12, thCx + 8, thCy - 12, TEAL_HI);
  p.line(thCx + 8, thCy - 12, thCx + 14, thCy - 8, RIM_HI);

  // the open bay is drawn over the belly, so the bomb warning is never hidden by the armour
  if (q.bayOpen > 0) {
    // open bay: dark cavity, orange interior glow, visible bomb rack
    p.ellipse(bayCx, bayY, 16, 5.2, [OL, 0x1a0c0a, 0x32160c, 0x4a200c]);
    p.ellipse(bayCx, bayY + 0.5, 13, 3.8, [0x3a1608, 0x6a2a0a, 0x9a440e]);
    const glow = Math.min(3, q.bayOpen);
    p.ellipse(bayCx, bayY + 0.5, 9 + glow, 2.6 + glow * 0.4, [0x6a2a08, 0xc06010, 0xf09a20]);
    p.ellipse(bayCx, bayY + 0.5, 5 + glow * 0.6, 1.8, [0xf0a020, 0xffe070]);
    p.ellipse(bayCx - 1, bayY + 0.5, 2.2, 1.2, [WHITE]);
    // bombs on the rack
    for (const bx of [bayCx - 8, bayCx, bayCx + 8]) {
      p.ellipse(bx, bayY - 0.5, 2.4, 2.8, GUN_DK);
      p.px(Math.round(bx) - 1, Math.round(bayY) - 2, GOLD[4]);
    }
    // bay doors swung down
    p.poly([[bayCx - 17, bayY - 1], [bayCx - 12, bayY - 1], [bayCx - 14, bayY + 4], [bayCx - 19, bayY + 3]], RUST_DK);
    p.poly([[bayCx + 17, bayY - 1], [bayCx + 12, bayY - 1], [bayCx + 14, bayY + 4], [bayCx + 19, bayY + 3]], RUST_DK);
    if (q.bayFlash > 0) {
      p.ellipse(bayCx, bayY + 2, 5, 3.4, GOLD);
      p.ellipse(bayCx, bayY + 2, 2.8, 2.0, [WHITE]);
      p.px(bayCx - 10, bayY + 2, GOLD[4]);
      p.px(bayCx + 9, bayY + 3, GOLD[4]);
    }
  }

  // ---- head: armoured rim and huge faceted glass eye/cockpit --------------
  const hdCx = 86 + dx;
  const hdCy = 35 + dy;
  // head casing
  p.ellipse(hdCx, hdCy, 15, 14, RUST_DK);
  p.poly([
    [hdCx - 12, hdCy - 8], [hdCx - 2, hdCy - 14], [hdCx + 10, hdCy - 10],
    [hdCx + 14, hdCy + 1], [hdCx + 8, hdCy + 11], [hdCx - 8, hdCy + 11],
    [hdCx - 14, hdCy + 2],
  ], RUST);
  // brow plate over the eye
  p.poly([
    [hdCx - 12, hdCy - 8], [hdCx - 2, hdCy - 14], [hdCx + 10, hdCy - 10],
    [hdCx + 12, hdCy - 4], [hdCx - 4, hdCy - 8],
  ], RUST_DK);
  p.line(hdCx - 8, hdCy - 10, hdCx + 8, hdCy - 10, RIM_HI);
  // small rear compound eye sliver (gives the dragonfly pair of eyes)
  p.ellipse(hdCx - 9, hdCy - 1, 4.2, 5.6, TEAL_DK);
  p.ellipse(hdCx - 9, hdCy - 1, 2.8, 4.0, GLASS);
  p.px(hdCx - 10, hdCy - 4, TEAL_HI);
  // main faceted eye/cockpit dome
  p.ellipse(hdCx + 2, hdCy - 1, 11.2, 10.6, GLASS_DK);
  p.ellipse(hdCx + 2, hdCy - 1, 9.6, 9.2, GLASS);
  // glass facets: diagonal grid and hex-like ribs
  for (let i = -7; i <= 7; i += 4) {
    p.line(hdCx + 2 + i, hdCy - 9, hdCx + 2 + i - 3, hdCy + 8, GLASS_DK[2]);
    p.line(hdCx - 7, hdCy + i * 0.9, hdCx + 11, hdCy + i * 0.9, GLASS_DK[2]);
  }
  // bright rim and specular highlight on the glass
  p.line(hdCx - 6, hdCy - 6, hdCx + 1, hdCy - 9, TEAL_HI);
  p.line(hdCx + 1, hdCy - 9, hdCx + 8, hdCy - 5, WHITE);
  p.ellipse(hdCx + 5, hdCy - 4, 2.4, 1.8, [GLASS[4], WHITE]);
  p.px(hdCx + 6, hdCy - 5, WHITE);
  // warm orange lower cheek/mandible plate
  p.poly([
    [hdCx - 8, hdCy + 9], [hdCx + 9, hdCy + 8], [hdCx + 11, hdCy + 13],
    [hdCx - 3, hdCy + 14],
  ], RUST_COOL);
  p.line(hdCx - 5, hdCy + 11, hdCx + 8, hdCy + 10, RIM_HI);

  // ---- chin gun -----------------------------------------------------------
  const gunCx = hdCx + 8;
  const gunCy = hdCy + 9;
  if (q.aimGlow > 0) {
    const r = 2.5 + q.aimGlow * 1.1;
    p.ellipse(gunCx - 1, gunCy, r + 1.8, r + 1.0, RED);
    p.ellipse(gunCx - 1, gunCy, r + 0.4, r * 0.8, FIRE);
    p.ellipse(gunCx - 1, gunCy, r * 0.45, r * 0.4, GOLD);
  }
  p.ellipse(gunCx - 2, gunCy, 5.4, 4.0, GUN_DK);
  p.capsule(gunCx, gunCy, gunCx + 6, gunCy + 0.5, 2.2, 1.7, GUN_DK);
  p.capsule(gunCx + 1, gunCy + 2.2, gunCx + 7, gunCy + 2.6, 1.8, 1.4, GUN_DK);
  p.line(gunCx + 1, gunCy - 1, gunCx + 6, gunCy - 0.5, GUN[4]);
  p.px(gunCx + 6, gunCy + 1, RED[4]);
  if (q.muzzle > 0) {
    const m = q.muzzle === 1 ? 1 : 2;
    p.ellipse(gunCx + 5, gunCy + 1, 2.0 + m * 0.8, 1.8 + m * 0.6, FIRE);
    p.ellipse(gunCx + 5, gunCy + 1, 0.9 + m * 0.4, 0.8 + m * 0.3, GOLD);
    p.px(gunCx + 7, gunCy - 1, GOLD[4]);
  }

  // ---- phase damage baked in ----------------------------------------------
  if (dmg >= 1) {
    // dents, scorch marks and a torn panel on the thorax
    p.ellipse(thCx - 6, thCy + 4, 4.8, 3.4, [OL, 0x1a1020, 0x2e2436, 0x3e3040]);
    p.ellipse(thCx + 6, thCy - 1, 3.4, 2.6, [OL, 0x1a1020, 0x38201e, 0x5a3020]);
    p.line(thCx + 2, thCy - 6, thCx + 6, thCy + 3, OL);
    p.line(thCx + 6, thCy + 3, thCx + 11, thCy + 1, OL);
    p.px(thCx - 10, thCy + 4, RUST[4]);
    // soot on the tail boom
    p.ellipse(28 + dx, 41 + dy, 3.8, 2.6, [OL, 0x1c1418, 0x2e2428]);
  }
  if (dmg >= 2) {
    // phase 3: cracked main eye, more open breaches and fire
    p.line(hdCx - 3, hdCy - 8, hdCx + 1, hdCy - 2, OL);
    p.line(hdCx + 1, hdCy - 2, hdCx - 2, hdCy + 5, OL);
    p.line(hdCx + 1, hdCy - 2, hdCx + 9, hdCy + 2, OL);
    p.line(hdCx + 4, hdCy - 6, hdCx + 7, hdCy + 4, OL);
    p.line(hdCx - 2, hdCy - 7, hdCx + 2, hdCy - 2, WHITE);
    p.line(hdCx + 2, hdCy - 1, hdCx + 8, hdCy + 2, TEAL_HI);
    p.line(hdCx + 0, hdCy + 1, hdCx - 2, hdCy + 4, TEAL_HI);
    p.ellipse(hdCx + 1, hdCy - 2, 1.8, 1.6, [WHITE, TEAL_HI]);
    p.px(hdCx + 4, hdCy + 1, WHITE);
    // torn thorax panel with glowing inside
    p.ellipse(thCx + 8, thCy + 1, 5.4, 4.2, [OL, 0x1a0e12]);
    p.ellipse(thCx + 8, thCy + 1, 3.6, 2.6, RED);
    p.ellipse(thCx + 8, thCy + 1, 1.8, 1.3, GOLD);
  }

  if (q.dead) {
    // rotors stopped: blades drooped and still, smoke stains
    p.line(13 + dx, 20 + dy, 48 + dx, 26 + dy, TEAL_DK[3]);
    p.line(44 + dx, 18 + dy, 91 + dx, 24 + dy, TEAL_DK[3]);
  }

  // bright rim re-stroke to keep the silhouette readable at phone size
  p.line(thCx - 12, thCy - 9, thCx + 4, thCy - 11, RIM_HI);
  p.line(hdCx - 4, hdCy - 12, hdCx + 7, hdCy - 10, RIM_HI);

  return p.outline(OL);
}

/** Damage overlay (smoke, fire) for a damage level; used by the composite contact sheet. */
function smokePuffs(p: Pix, f: number, baseX: number, baseY: number): void {
  for (let i = 0; i < 5; i++) {
    const x = baseX + ((i * 5 + f * 2) % 13) - 6;
    const y = baseY - i * 2.4 - f;
    if (y < 5) continue;
    const r = 1.9 + i * 0.55 + ((i + f) % 2) * 0.4;
    p.ellipse(x, y, r, r * 0.8, SMOKE);
    p.ellipse(x + 0.4, y - 0.5, r * 0.5, r * 0.4, [SMOKE[4], 0xffffff]);
  }
}

function firePuffs(p: Pix, f: number, x0: number, y0: number): void {
  for (let i = 0; i < 3; i++) {
    const x = x0 + (i - 1) * 5 + ((f + i) % 2);
    const y = y0 - i % 2 * 2;
    const h = 6 + ((f + i) % 3) * 2;
    p.poly([[x - 4, y], [x - 1, y - h * 0.6], [x, y - h], [x + 2, y - h * 0.55], [x + 4, y]], RED, { shade: 2 });
    p.poly([[x - 2.2, y], [x, y - h * 0.55], [x + 2.2, y]], FIRE, { shade: 3 });
    p.poly([[x - 0.9, y], [x, y - h * 0.25], [x + 0.9, y]], GOLD, { shade: 4 });
  }
}

function damaged(base: Pix, dmg: 0 | 1 | 2, f: number, x: number, y: number): Pix {
  if (dmg === 0) return base;
  const out = base.clone();
  if (dmg >= 1) {
    // smoke drifting up from the rear thorax
    smokePuffs(out, f, x - 2, y - 15);
    if (dmg >= 2) {
      firePuffs(out, f, x - 2, y - 12);
      firePuffs(out, f + 1, x - 24, y - 4);
      // extra dark smoke
      smokePuffs(out, f + 2, x + 5, y - 19);
      // cracked eye flashes
      const ox = 88;
      const oy = 34;
      out.line(ox - 3, oy - 7, ox + 1, oy - 1, f % 2 === 0 ? WHITE : TEAL_HI);
      out.line(ox + 1, oy - 1, ox + 8, oy + 2, OL);
      out.line(ox + 1, oy - 1, ox - 2, oy + 5, f % 2 === 0 ? WHITE : OL);
      out.px(ox + 3, oy - 4, WHITE);
      out.px(ox + 5, oy + 2, RED[4]);
    }
  }
  return out;
}

function tintFrame(src: Pix): Pix {
  return src.clone().tint(0xffffff, 0.85);
}

function darkFrame(src: Pix): Pix {
  return src.clone().mapColors((c) => {
    const r = Math.round(((c >> 16) & 255) * 0.5);
    const g = Math.round(((c >> 8) & 255) * 0.5);
    const b = Math.round((c & 255) * 0.5);
    return (r << 16) | (g << 8) | b;
  });
}

const WINDUP_FRAMES = 3;
const ATTACK_FRAMES = 2;
const RECOVER_FRAMES = 2;

function capungAnims(dmg: 0 | 1 | 2): Record<string, Pix[]> {
  const build = (q: Partial<CapungPose>) => damaged(drawCapungPose({ ...IDLE, ...q }, dmg), dmg, (q.rotor ?? 0), 57, 38);
  const fly = [0, 1, 2, 3].map((i) =>
    build({ rotor: i, tailRotor: i, bodyDy: i === 1 || i === 2 ? 1 : 0 }),
  );
  const windupAim = [1, 2, 3].map((g) =>
    build({ rotor: g % 4, tailRotor: g % 4, aimGlow: g, bodyDy: g === 3 ? 1 : 0 }),
  );
  const windupBombs = [1, 2, 3].map((o) =>
    build({ rotor: o % 4, tailRotor: o % 4, bayOpen: o, bodyDy: o === 2 ? 1 : 0 }),
  );
  const windupRain = [1, 2, 3].map((f) =>
    build({ rotor: f % 4, tailRotor: f % 4, flare: f, bodyDy: f === 3 ? 1 : 0 }),
  );
  const attackAim = [1, 2].map((m) =>
    build({ rotor: m, tailRotor: m, muzzle: m, bodyDx: -1, bodyDy: m === 1 ? 1 : 0 }),
  );
  const attackBombs = [1, 2].map((m) =>
    build({ rotor: m + 1, tailRotor: m + 1, bayOpen: 3, bayFlash: m, bodyDy: m === 1 ? 1 : 0 }),
  );
  const attackRain = [1, 2].map((m) =>
    build({ rotor: m + 2, tailRotor: m + 2, flare: m === 1 ? 3 : 2, muzzle: 0, bodyDy: m === 1 ? 1 : 0 }),
  );
  const recover = [0, 1].map((i) =>
    build({ rotor: i % 4, tailRotor: i % 4, vent: i + 1, bodyDy: i }),
  );
  const poseFly = fly[0];
  const hit = [tintFrame(poseFly)];
  const dead = [damaged(drawCapungPose({ ...IDLE, rotor: 0, tailRotor: 0, dead: true, bodyDy: 0 }, dmg), dmg, 1, 57, 38)];
  const dW = [tintFrame(dead[0])];
  const dD = [darkFrame(dead[0])];
  return { fly, windupAim, windupBombs, windupRain, attackAim, attackBombs, attackRain, recover, hit, dead, dW, dD };
}

/** Full sheet: phase 1 anims, phase 2 with the 'D' suffix, phase 3 with the 'DD' suffix. */
export function buildCapungFrames(): Record<string, Pix[]> {
  const p1 = capungAnims(0);
  const p2 = capungAnims(1);
  const p3 = capungAnims(2);
  const out: Record<string, Pix[]> = {};
  for (const name of Object.keys(p1)) {
    out[name] = p1[name];
    out[name + 'D'] = p2[name];
    out[name + 'DD'] = p3[name];
  }
  return out;
}

/** One assembled frame per anim and damage level, for contact sheets. */
export function buildCapungCompositeFrames(): Record<string, Pix[]> {
  const sheet = buildCapungFrames();
  const out: Record<string, Pix[]> = {};
  for (const name of Object.keys(sheet)) {
    out[name] = [sheet[name][0]];
  }
  return out;
}
