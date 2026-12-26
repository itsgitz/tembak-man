import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

// Shield soldier sprite frames. Pure: no three. Frames are 80x52, facing RIGHT, like soldier-frames.ts.
// The body is centred on frame x 40. Feet stand on GROUND. The riot shield is painted per pixel so it can tilt.

type V = [number, number];

export const SHIELD_FRAME_W = 80;
export const SHIELD_FRAME_H = 52;
const CX = 40;
const GROUND = 49.8;
const LEG = 6.4;
const SW = 9; // shield width, px
const SH = 32; // shield height, px (shin to chin)

const UNIFORM: Ramp = [0x1c2036, 0x2c3456, 0x44507a, 0x627096, 0x8290b0];
const UNIFORM_FAR: Ramp = [0x12142a, 0x1e2440, 0x2e3660, 0x46507a, 0x5e6a90];
const BOOT: Ramp = RAMPS.leather;
const BOOT_FAR: Ramp = [0x100c14, 0x1e1420, 0x321e22, 0x4a2e26, 0x6a4630];
const SKIN: Ramp = RAMPS.skin;
const SKIN_FAR: Ramp = [0x3a1e34, 0x5a3440, 0x7e4e4a, 0xa6705c, 0xc8906c];
const FACE: Ramp = [0xc88a64, 0xe0a878, 0xf0b888, 0xf8ccA0, 0xfff0d8];
const STEEL: Ramp = RAMPS.steel;
const GUNM: Ramp = RAMPS.gunmetal;
const HAIR: Ramp = [0x1a1020, 0x2e1e24, 0x4a3028, 0x6a4634, 0x8a6044];
const INK = 0x120c14;
const YELLOW = 0xf2c81e;
const BLACK_STRIPE = 0x1a1410;
const FIRE_HOT = 0xffb050;
const FIRE_CORE = 0xff6a1c;

interface Leg { hip: V; knee: V; ankle: V }

/** Everything one frame needs. Angles in radians, offsets in px. */
export interface ShieldPose {
  lean: number; // px the neck leans forward (+) or back (-)
  breath: number; // px the body rises (negative = up)
  bendNear: number; // near knee bend (rad)
  bendFar: number; // far knee bend
  stepNear: number; // near hip angle, + forward
  stepFar: number;
  shield: ShieldSpec;
  open: boolean; // arms out, mouth open (recover)
  flash: boolean; // the shield face flashes (a blocked bullet)
}

/** The shield: centre, tilt (rad, + top leans forward), and whether it is lying on the ground. */
export interface ShieldSpec {
  cx: number;
  cy: number;
  ang: number;
  glint?: boolean;
}

function legAt(hip: V, a: number, bend: number): Leg {
  const knee: V = [hip[0] + LEG * Math.sin(a), hip[1] + LEG * Math.cos(a)];
  const b = a - bend;
  const ankle: V = [knee[0] + LEG * Math.sin(b), knee[1] + LEG * Math.cos(b)];
  return { hip, knee, ankle };
}

/** Shield centre that rests its lowest corner on the ground at x = cx (a lying or leaning shield). */
export function restingShield(cx: number, ang: number): ShieldSpec {
  let maxOff = -Infinity;
  for (const [u, v] of shieldCorners()) {
    const y = u * Math.sin(ang) + v * Math.cos(ang);
    maxOff = Math.max(maxOff, y);
  }
  return { cx, cy: GROUND - 1 - maxOff, ang };
}

function shieldCorners(): V[] {
  return [[-SW / 2, -SH / 2], [SW / 2, -SH / 2], [SW / 2, SH / 2], [-SW / 2, SH / 2]];
}

// ---- drawing ----

type T = (v: V) => V;
const ident: T = (v) => v;

function legDraw(p: Pix, leg: Leg, cloth: Ramp, boot: Ramp, t: T): void {
  const h = t(leg.hip);
  const k = t(leg.knee);
  const a = t(leg.ankle);
  p.capsule(h[0], h[1], k[0], k[1], 2.7, 2.2, cloth);
  p.capsule(k[0], k[1], a[0], a[1], 2.2, 1.9, cloth);
  p.capsule(a[0] - 0.6, a[1] + 0.4, a[0] + 3.4, a[1] + 1.8, 2.4, 1.8, boot);
}

function armDraw(p: Pix, sh: V, el: V, wr: V, cloth: Ramp, skin: Ramp, t: T): void {
  const s = t(sh);
  const e = t(el);
  const w = t(wr);
  p.capsule(s[0], s[1], e[0], e[1], 2.0, 1.8, cloth);
  p.capsule(e[0], e[1], w[0], w[1], 1.8, 1.5, cloth);
  p.ellipse(w[0], w[1], 1.6, 1.5, skin);
}

/** Body, head and far baton. Shield is not here: it is painted after the outline. */
function drawFigure(q: ShieldPose): Pix {
  const t = ident;
  const p = new Pix(SHIELD_FRAME_W, SHIELD_FRAME_H);
  const ref = legRefs(q);
  const H = t(ref.H);
  const N = t([ref.H[0] + q.lean, ref.H[1] - 10 + q.breath]);
  const C = t([ref.H[0] + q.lean + 1.2, ref.H[1] - 10 + q.breath - 6.8]);
  const nearHip: V = [ref.H[0] + 1.4, ref.H[1]];
  const farHip: V = [ref.H[0] - 1.4, ref.H[1]];

  // far side first: far leg, far arm with baton hanging behind
  legDraw(p, legAt(farHip, q.stepFar, q.bendFar), UNIFORM_FAR, BOOT_FAR, t);
  if (q.open) {
    armDraw(p, [N[0] - 1.5, N[1] + 3], [N[0] - 6, N[1] + 8], [N[0] - 8, N[1] + 15], UNIFORM_FAR, SKIN_FAR, ident);
  } else {
    armDraw(p, [N[0] - 1.5, N[1] + 3], [N[0] - 4.5, N[1] + 9.5], [N[0] - 4.5, N[1] + 15], UNIFORM_FAR, SKIN_FAR, ident);
  }
  // baton: short black stick from the far hand, down and back
  const hand = q.open ? [N[0] - 8, N[1] + 15] : [N[0] - 4.5, N[1] + 15];
  p.capsule(hand[0], hand[1], hand[0] - 2.2, hand[1] + 7, 0.9, 0.9, BOOT);
  p.px(Math.round(hand[0] - 2.2), Math.round(hand[1] + 7), STEEL[3]);

  // torso: a tapered tunic from hip to neck, plus a belt and a vest
  p.capsule(H[0], H[1] - 1, N[0], N[1] + 1, 5.6, 5.0, UNIFORM);
  p.poly(
    [[H[0] - 5.6, H[1] - 1], [H[0] + 5.6, H[1] - 1], [H[0] + 6.4, H[1] + 5.2], [H[0] + 0.5, H[1] + 6.2], [H[0] - 6, H[1] + 5]],
    UNIFORM,
  );
  p.capsule(H[0] - 5.6, H[1] - 0.2, H[0] + 5.8, H[1] - 0.2, 0.9, 0.9, BOOT);
  p.box(Math.round(H[0] - 1), Math.round(H[1] - 1), 2, 2, [STEEL[1]]);

  legDraw(p, legAt(nearHip, q.stepNear, q.bendNear), UNIFORM, BOOT, t);

  // head: bare-faced under a steel helmet, eyes sit above the shield's top edge
  p.ellipse(C[0], C[1], 4.8, 5.0, FACE);
  const hairAt = t([ref.H[0] + q.lean - 2.2, ref.H[1] - 10 + q.breath - 9]);
  p.ellipse(hairAt[0], hairAt[1] + 0.3, 2.4, 1.5, HAIR);
  helmet(p, C, q.open);
  eyes(p, C, q.open);
  if (q.open) {
    // open mouth, panting
    p.ellipse(C[0] + 2.4, C[1] + 2.5, 1.0, 1.2, [0x4a1a1e, 0x6a2a2a, 0x7a2a2a, 0x8a3a2e, 0x8a3a2e]);
  }

  // near arm: upper arm and forearm reach the shield grip (painted over the shield later)
  const shoulder: V = [N[0] + 1.8, N[1] + 3];
  if (q.open) {
    armDraw(p, shoulder, [N[0] + 6, N[1] + 10], [N[0] + 12, N[1] + 13], UNIFORM, SKIN, t);
  } else {
    armDraw(p, shoulder, [N[0] + 4.5, N[1] + 9], grip(q.shield), UNIFORM, SKIN, t);
  }
  return p;
}

/** Hip anchor point before any transform: the body stands with its lower foot on GROUND. */
function legRefs(q: ShieldPose): { H: V } {
  const nearRel = legAt([0, 0], q.stepNear, q.bendNear);
  const farRel = legAt([0, 0], q.stepFar, q.bendFar);
  const hy = GROUND - Math.max(nearRel.ankle[1], farRel.ankle[1]);
  return { H: [CX, hy] };
}

/** Grip point on the shield's rear face: a hand just inside the rear rim. */
function grip(s: ShieldSpec): V {
  return localToWorld(s, -SW / 2 + 1.2, 6);
}

function helmet(p: Pix, C: V, open: boolean): void {
  const cx = C[0];
  const cy = C[1];
  p.poly(
    [
      [cx - 5.4, cy - 0.4],
      [cx - 5.2, cy - 4.8],
      [cx - 2.2, cy - 7.4],
      [cx + 2.6, cy - 7.2],
      [cx + 5.4, cy - 4.2],
      [cx + 6.6, cy - 1.6],
      [cx + 5.6, cy - 0.2],
    ],
    GUNM,
  );
  p.capsule(cx - 5, cy - 0.6, cx + 6.2, cy - 1.2, 0.8, 0.8, STEEL);
  // riveted brim line and a dark visor band
  p.line(Math.round(cx - 3), Math.round(cy - 5), Math.round(cx + 2), Math.round(cy - 6), STEEL[4]);
  if (open) p.px(Math.round(cx - 4), Math.round(cy - 1), INK);
}

function eyes(p: Pix, C: V, open: boolean): void {
  const ex = Math.round(C[0] + 1.2);
  const ey = Math.round(C[1] - 0.4);
  if (open) {
    // squeezed eyes, wide brow
    p.px(ex, ey + 1, INK);
    p.px(ex + 3, ey + 1, INK);
    return;
  }
  p.box(ex, ey, 1, 2, [INK]);
  p.box(ex + 3, ey, 1, 2, [INK]);
  p.px(ex, ey - 1, 0x2a1418);
  p.px(ex + 3, ey - 1, 0x2a1418);
}

/** World point of a local shield point (u along width, v along height, both from the centre). */
function localToWorld(s: ShieldSpec, u: number, v: number): V {
  const c = Math.cos(s.ang);
  const sn = Math.sin(s.ang);
  return [s.cx + u * c - v * sn, s.cy + u * sn + v * c];
}

/**
 * Paints the riot shield pixel by pixel: a steel face with a dark rim, a yellow-black hazard band
 * across the top, a viewing slot and rivets. Rotated by s.ang. Flash lightens the face.
 */
function paintShield(p: Pix, s: ShieldSpec, flash: boolean): void {
  const c = Math.cos(s.ang);
  const sn = Math.sin(s.ang);
  const x0 = Math.floor(s.cx - SH / 2 - 2);
  const x1 = Math.ceil(s.cx + SH / 2 + 2);
  const y0 = Math.floor(s.cy - SH / 2 - 2);
  const y1 = Math.ceil(s.cy + SH / 2 + 2);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      if (px < 0 || py < 0 || px >= SHIELD_FRAME_W || py >= SHIELD_FRAME_H) continue;
      const dx = px + 0.5 - s.cx;
      const dy = py + 0.5 - s.cy;
      // back into the shield's own frame: lu across, lv down from the top-left corner
      const lu = dx * c + dy * sn + SW / 2;
      const lv = -dx * sn + dy * c + SH / 2;
      if (lu < 0 || lv < 0 || lu >= SW || lv >= SH) continue;
      p.px(px, py, shieldColour(lu, lv, flash, s.glint === true));
    }
  }
}

function shieldColour(lu: number, lv: number, flash: boolean, glint: boolean): number {
  const rim = lu < 1 || lu >= SW - 1 || lv < 1 || lv >= SH - 1;
  if (rim) return glint ? FIRE_CORE : GUNM[1];
  // warning: the whole face glows, except the band and the slot
  if (glint && lv >= 9) return lu < 3 ? FIRE_HOT : FIRE_CORE;
  // hazard band across the top third, diagonal yellow and black stripes
  if (lv >= 3 && lv < 9) {
    return (Math.floor(lu + lv) % 4) < 2 ? YELLOW : BLACK_STRIPE;
  }
  // viewing slot
  if (Math.abs(lu - SW / 2) < 0.9 && lv >= 14 && lv < 20) return INK;
  // rivets
  const rivet = (ru: number, rv: number) => Math.abs(lu - ru) < 0.7 && Math.abs(lv - rv) < 0.7;
  if (rivet(2, 14) || rivet(7, 14) || rivet(2, 26) || rivet(7, 26)) return STEEL[4];
  if (flash) return STEEL[4];
  // steel face: a light edge on the left, mid steel elsewhere, dark toward the bottom
  if (lu < 2) return STEEL[3];
  if (lv > SH - 5) return STEEL[1];
  return STEEL[2];
}

/** Whole figure with the shield painted on top. */
function drawSoldierShield(q: ShieldPose): Pix {
  const p = drawFigure(q);
  p.outline();
  paintShield(p, q.shield, q.flash);
  // the hand peeks over the rear rim
  if (!q.open) {
    const g = grip(q.shield);
    p.ellipse(g[0], g[1], 1.6, 1.5, SKIN);
  }
  return p;
}

// ---- poses ----

const BASE: ShieldPose = {
  lean: 0,
  breath: 0,
  bendNear: 0.08,
  bendFar: 0.08,
  stepNear: 0.05,
  stepFar: -0.05,
  shield: { cx: 49.5, cy: GROUND - 20, ang: 0.04 },
  open: false,
  flash: false,
};

function walkPose(k: number): Partial<ShieldPose> {
  const phi = (k / 8) * Math.PI * 2;
  return {
    stepNear: 0.5 * Math.sin(phi),
    stepFar: 0.5 * Math.sin(phi + Math.PI),
    bendNear: 0.15 + 0.7 * Math.max(0, Math.cos(phi)),
    bendFar: 0.15 + 0.7 * Math.max(0, Math.cos(phi + Math.PI)),
    breath: -0.4 * Math.abs(Math.sin(phi)),
    lean: 0.6,
  };
}

function withPose(base: ShieldPose, extra: Partial<ShieldPose>): ShieldPose {
  return { ...base, ...extra, shield: { ...base.shield, ...(extra.shield ?? {}) } };
}

export function shieldFrames(): Record<string, Pix[]> {
  const idle = [0, 0.3, 0.6, 0.9].map((b) => drawSoldierShield(withPose(BASE, { breath: -b * 0.6 })));
  const walk = Array.from({ length: 8 }, (_, k) => drawSoldierShield(withPose(BASE, { ...walkPose(k), shield: { cx: 49.5, cy: GROUND - 20 - Math.abs(Math.sin((k / 8) * Math.PI * 2)) * 0.6, ang: 0.04 } })));
  const windup = [
    withPose(BASE, { lean: -0.5, bendNear: 0.3, bendFar: 0.3, shield: { cx: 48, cy: GROUND - 20, ang: -0.1 } }),
    withPose(BASE, { lean: -1, bendNear: 0.5, bendFar: 0.5, breath: 0.5, shield: { cx: 46, cy: GROUND - 20, ang: -0.25 } }),
    withPose(BASE, { lean: -1.2, bendNear: 0.6, bendFar: 0.6, breath: 0.8, shield: { cx: 45.5, cy: GROUND - 20, ang: -0.35 } }),
    withPose(BASE, { lean: -1.2, bendNear: 0.6, bendFar: 0.6, breath: 0.8, shield: { cx: 45.5, cy: GROUND - 20, ang: -0.35, glint: true } }),
  ].map((q) => drawSoldierShield(q));
  const bash = [
    withPose(BASE, { lean: 2, stepNear: 0.35, stepFar: -0.3, shield: { cx: 55, cy: GROUND - 20, ang: 0 } }),
    withPose(BASE, { lean: 3, stepNear: 0.5, stepFar: -0.4, shield: { cx: 58, cy: GROUND - 20, ang: 0 } }),
  ].map((q) => drawSoldierShield(q));
  // recover: the shield drops flat in front of his feet, and he bends over it, out of breath
  const down = restingShield(57, 1.42);
  const recover = [
    withPose(BASE, { lean: 2, open: true, shield: restingShield(55, 0.8) }),
    withPose(BASE, { lean: 3.5, open: true, breath: 1.5, bendNear: 0.35, bendFar: 0.35, shield: down }),
    withPose(BASE, { lean: 4, open: true, breath: 2.5, bendNear: 0.45, bendFar: 0.45, shield: down }),
    withPose(BASE, { lean: 3.5, open: true, breath: 1.5, bendNear: 0.35, bendFar: 0.35, shield: down }),
  ].map((q) => drawSoldierShield(q));
  const hit = [drawSoldierShield(withPose(BASE, { flash: true }))];
  return { idle, walk, windup, bash, recover, die: dieFrames(), hit };
}

// ---- death: the body falls backward, the shield flies off separately ----

/**
 * Turns a finished figure as a picture (nearest pixel) about its hip, then moves it so its lowest pixel
 * stands on the ground and its middle is at cx. The body stays whole at every angle.
 */
function tipped(src: Pix, th: number, cx: number): Pix {
  const c = Math.cos(th);
  const s = Math.sin(th);
  const px = CX;
  const py = GROUND - 14;
  const hits: [number, number, number][] = [];
  let x0 = Infinity;
  let x1 = -Infinity;
  let bottom = -Infinity;
  for (let y = -40; y < 100; y++) {
    for (let x = -40; x < 120; x++) {
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      const sx = Math.floor(px + dx * c + dy * s);
      const sy = Math.floor(py - dx * s + dy * c);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const k = (sy * src.w + sx) * 4;
      if (src.data[k + 3] === 0) continue;
      hits.push([x, y, (src.data[k] << 16) | (src.data[k + 1] << 8) | src.data[k + 2]]);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      bottom = Math.max(bottom, y);
    }
  }
  const out = new Pix(SHIELD_FRAME_W, SHIELD_FRAME_H);
  const ox = Math.round(cx - (x0 + x1) / 2);
  const oy = SHIELD_FRAME_H - 2 - bottom;
  for (const [x, y, col] of hits) out.px(x + ox, y + oy, col);
  return out;
}

function dieFrames(): Pix[] {
  const falls = [-0.12, -0.45, -0.95, -1.3, -Math.PI / 2, -Math.PI / 2, -Math.PI / 2];
  const middle = [39, 37, 33, 30, 28, 28, 28];
  const shieldPath: ShieldSpec[] = [
    { cx: 51, cy: GROUND - 20, ang: 0.1 },
    { cx: 56, cy: GROUND - 25, ang: 0.5 },
    { cx: 60, cy: GROUND - 24, ang: 0.95 },
    { cx: 61, cy: GROUND - 14, ang: 1.3 },
    restingShield(62, Math.PI / 2),
    restingShield(62, Math.PI / 2),
    restingShield(62, Math.PI / 2),
  ];
  const body = drawFigure(withPose(BASE, { open: true, stepNear: 0.25, stepFar: -0.2 }));
  return falls.map((th, i) => {
    const p = tipped(body, th, middle[i]).outline();
    paintShield(p, shieldPath[i], false);
    return p;
  });
}

/** Pure frame set for bakeSheet. Anim row order is the object key order. */
export function buildShieldSoldierFrames(): Record<string, Pix[]> {
  return shieldFrames();
}
