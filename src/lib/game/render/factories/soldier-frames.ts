import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

// Enemy grunt sprite frames. Pure: no three. Frames are 80x52, facing RIGHT.
// The body is centred on frame x 40 (drawn at +12 px); the hitbox origin is that centre, bottom edge.

type V = [number, number];

export const SOLDIER_FRAME_W = 80;
export const SOLDIER_FRAME_H = 52;
export const OX = 12; // horizontal offset that centres the 56 px figure in the 80 px frame
export const GROUND = 49.8;
const LEG = 6.4;
/** Muzzle height above the feet when aiming: 25 px (about 1.5 units, where the bullet spawns, see SOLDIER_MUZZLE_Y). Above a crouched hero's top (1.2 units = 19 px). */
const MUZZLE_Y = GROUND - 25;
const INK = 0x120c14;

export const KHAKI: Ramp = [0x2c2638, 0x4e4632, 0x7a6a40, 0xa8905a, 0xd4bc84];
export const KHAKI_FAR: Ramp = [0x1c1a2c, 0x2e2c1e, 0x4c4628, 0x6c6240, 0x8c8054];
export const SKIN: Ramp = RAMPS.skin;
export const SKIN_FAR: Ramp = [0x3a1e34, 0x5a3440, 0x7e4e4a, 0xa6705c, 0xc8906c];
// bright face: shadow only at the jaw edge (lowest index)
export const FACE: Ramp = [0xc88a64, 0xe0a878, 0xf0b888, 0xf8ccA0, 0xfff0d8];
export const HAIR: Ramp = [0x1a1020, 0x2e1e24, 0x4a3028, 0x6a4634, 0x8a6044];
const STEEL: Ramp = RAMPS.steel;
const LEATHER: Ramp = RAMPS.leather;
export const BOOT: Ramp = [0x100c14, 0x1e1420, 0x321e22, 0x4a2e26, 0x6a4630];
export const BOOT_FAR: Ramp = [0x0c0a12, 0x161018, 0x261a1e, 0x3a2820, 0x4e3626];
const WOOD: Ramp = [0x2e1a10, 0x5a3418, 0x8a5428, 0xb07a40, 0xd8a862];
const GUNM: Ramp = RAMPS.gunmetal;
const SAND: Ramp = RAMPS.sand;
const FIRE = RAMPS.fire;

export const LIVE_FACE = [
  '.BBB.BBB.', // heavy angry brows
  '.WKW.WKW.',
  '.WWW.WWW.',
  '.........',
  '..MMM....',
  '..KKK....',
];
export const DEAD_FACE = [
  '.K.K.K.K.', // X eyes
  '..K...K..',
  '.K.K.K.K.',
  '.........',
  '..MMM....', // open mouth
  '..KKK....',
];
const FACE_PAL = { B: 0x2a1418, K: INK, W: 0xf4f0e0, M: 0x7a2a2a } as const;

interface Leg { hip: V; knee: V; ankle: V }
interface Arm { sh: V; el: V; wr: V }

export interface Skel {
  H: V; // hip centre
  N: V; // neck
  C: V; // head centre
  th: number; // body rotation applied (0 upright)
  legFar: Leg;
  legNear: Leg;
  armFar: Arm;
  armNear: Arm;
  rifle: [V, V] | null; // butt, muzzle
  helmet: V | null; // null = worn; otherwise loose helmet centre
  flash: number; // 0 none, 1..3 muzzle flash size
  dead: boolean; // X eyes
}

export interface Pose {
  legNear: number; // hip angle, + = forward (rad)
  legFar: number;
  kneeNear: number; // knee bend, + = bends backward (rad)
  kneeFar: number;
  breath: number; // px, negative = up
  lean: number; // px forward at neck
  arms: 'carry' | 'aim';
  recoil: number;
  flash: number;
}

function lerp(a: V, b: V, t: number): V {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function legAt(hip: V, a: number, bend: number): Leg {
  const knee: V = [hip[0] + LEG * Math.sin(a), hip[1] + LEG * Math.cos(a)];
  const b = a - bend;
  const ankle: V = [knee[0] + LEG * Math.sin(b), knee[1] + LEG * Math.cos(b)];
  return { hip, knee, ankle };
}

/** Standing / walking / aiming skeleton. Legs are solved, then the body is lifted so the lower foot touches GROUND. */
export function stand(q: Pose): Skel {
  const nearRel = legAt([0, 0], q.legNear, q.kneeNear);
  const farRel = legAt([0, 0], q.legFar, q.kneeFar);
  const hy = GROUND - Math.max(nearRel.ankle[1], farRel.ankle[1]);
  const H: V = [28, hy];
  const legNear = legAt([H[0] + 1.6, hy], q.legNear, q.kneeNear);
  const legFar = legAt([H[0] - 1.6, hy], q.legFar, q.kneeFar);

  const N: V = [H[0] + q.lean, hy - 9.5 + q.breath];
  const C: V = [N[0] + 1.2, N[1] - 7];
  const shN: V = [N[0] + 1.8, N[1] + 3];
  const shF: V = [N[0] - 1.8, N[1] + 3];

  let rifle: [V, V];
  let armNear: Arm;
  let armFar: Arm;
  if (q.arms === 'carry') {
    const butt: V = [N[0] - 9, N[1] + 8];
    const muzzle: V = [N[0] + 18, N[1] + 3];
    rifle = [butt, muzzle];
    armNear = { sh: shN, el: [N[0] + 7, N[1] + 10], wr: lerp(butt, muzzle, 0.5) };
    armFar = { sh: shF, el: [N[0] - 3, N[1] + 10], wr: lerp(butt, muzzle, 0.22) };
  } else {
    const butt: V = [N[0] - 5 - q.recoil, N[1] + 3.5 - q.recoil * 0.3];
    const muzzle: V = [N[0] + 24 - q.recoil * 0.4, MUZZLE_Y];
    rifle = [butt, muzzle];
    armNear = { sh: shN, el: [N[0] + 6, N[1] + 8.5], wr: lerp(butt, muzzle, 0.55) };
    armFar = { sh: shF, el: [N[0] - 3, N[1] + 7.5], wr: lerp(butt, muzzle, 0.12) };
  }
  return { H, N, C, th: 0, legFar, legNear, armFar, armNear, rifle, helmet: null, flash: q.flash, dead: false };
}

function walkPose(k: number): Pose {
  const phi = (k / 8) * Math.PI * 2;
  return {
    legNear: 0.72 * Math.sin(phi),
    legFar: 0.72 * Math.sin(phi + Math.PI),
    kneeNear: 0.2 + 0.95 * Math.max(0, Math.cos(phi)),
    kneeFar: 0.2 + 0.95 * Math.max(0, Math.cos(phi + Math.PI)),
    breath: 0,
    lean: 1,
    arms: 'carry',
    recoil: 0,
    flash: 0,
  };
}

export const IDLE: Pose = { legNear: 0.05, legFar: -0.05, kneeNear: 0.04, kneeFar: 0.04, breath: 0, lean: 0, arms: 'carry', recoil: 0, flash: 0 };
const AIM: Pose = { legNear: 0.06, legFar: -0.1, kneeNear: 0.05, kneeFar: 0.08, breath: 0, lean: 1, arms: 'aim', recoil: 0, flash: 0 };

// ---- drawing ----

export function rotOff(dx: number, dy: number, th: number): V {
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [dx * c - dy * s, dx * s + dy * c];
}

export function legDraw(p: Pix, leg: Leg, cloth: Ramp, boot: Ramp): void {
  const { hip, knee, ankle } = leg;
  p.capsule(hip[0], hip[1], knee[0], knee[1], 2.9, 2.4, cloth);
  p.capsule(knee[0], knee[1], ankle[0], ankle[1], 2.4, 2.0, cloth);
  p.capsule(ankle[0] - 0.6, ankle[1] + 0.4, ankle[0] + 3.2, ankle[1] + 1.8, 2.5, 1.9, boot);
  p.capsule(ankle[0] - 0.6, ankle[1] + 1.2, ankle[0] + 3.4, ankle[1] + 1.9, 1.1, 1.0, boot);
}

export function armDraw(p: Pix, arm: Arm, cloth: Ramp, skin: Ramp): void {
  p.capsule(arm.sh[0], arm.sh[1], arm.el[0], arm.el[1], 2.1, 1.9, cloth);
  p.capsule(arm.el[0], arm.el[1], arm.wr[0], arm.wr[1], 1.9, 1.6, cloth);
  p.ellipse(arm.wr[0], arm.wr[1], 1.7, 1.6, skin);
}

function helmetDraw(p: Pix, cx: number, cy: number): void {
  p.poly(
    [
      [cx - 7, cy - 1.2],
      [cx - 6.6, cy - 5],
      [cx - 2.8, cy - 8.4],
      [cx + 2.8, cy - 8.2],
      [cx + 5.8, cy - 5.2],
      [cx + 7.6, cy - 2.4],
      [cx + 6.8, cy - 1],
    ],
    STEEL,
  );
  p.capsule(cx - 6.8, cy - 1.2, cx + 7.2, cy - 1.7, 0.9, 0.9, STEEL);
  p.line(Math.round(cx - 4), Math.round(cy - 6), Math.round(cx + 1), Math.round(cy - 7.3), STEEL[4]);
  p.capsule(cx - 6.2, cy - 1, cx - 3.2, cy + 4.8, 0.6, 0.6, LEATHER);
}

/** Stamps a hand-drawn bitmap around the head centre, rotated with the body. dx=col-3, dy=row-1. */
export function faceDraw(p: Pix, C: V, th: number, rows: string[]): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const c = row[rx];
      if (c === '.') continue;
      const [ox, oy] = rotOff(rx - 3, ry - 1, th);
      p.px(Math.floor(C[0] + ox), Math.floor(C[1] + oy), FACE_PAL[c as keyof typeof FACE_PAL]);
    }
  });
}

/** Body and head, outlined. Flash is added after the outline so it stays unlined. */
function drawBody(s: Skel): Pix {
  const p = new Pix(SOLDIER_FRAME_W, SOLDIER_FRAME_H);
  const { H, N, C, th } = s;

  legDraw(p, s.legFar, KHAKI_FAR, BOOT_FAR);
  armDraw(p, s.armFar, KHAKI_FAR, SKIN_FAR);

  // backpack with rolled bedroll
  p.ellipse(N[0] - 5.2, N[1] + 5.5, 3.6, 5.4, LEATHER);
  p.capsule(N[0] - 7.2, N[1] + 0.4, N[0] - 3.6, N[1] - 1.6, 2.2, 2.2, SAND);

  // greatcoat body and skirt
  p.capsule(H[0], H[1] - 1, N[0], N[1] + 1, 6.2, 5.0, KHAKI);
  p.poly(
    [
      [H[0] - 6.4, H[1] - 1],
      [H[0] + 6.4, H[1] - 1],
      [H[0] + 7.2, H[1] + 6.2],
      [H[0] + 1, H[1] + 7.4],
      [H[0] - 6.8, H[1] + 6],
    ],
    KHAKI,
  );

  legDraw(p, s.legNear, KHAKI, BOOT);

  p.capsule(H[0] - 6, H[1] - 0.5, H[0] + 6.2, H[1] - 0.5, 1, 1, LEATHER);
  p.capsule(N[0] - 4.5, N[1] + 3, H[0] + 4.5, H[1] - 1, 0.9, 0.9, LEATHER);
  p.capsule(N[0] + 4.5, N[1] + 3, H[0] - 4.5, H[1] - 1, 0.9, 0.9, LEATHER);
  p.box(Math.round(H[0] + 1), Math.round(H[1] + 1), 3, 3, LEATHER);

  if (s.rifle) {
    const [b, m] = s.rifle;
    const mid = lerp(b, m, 0.4);
    // brown wooden stock, 1 px thicker than before
    p.capsule(b[0], b[1], mid[0], mid[1], 2.1, 1.7, WOOD);
    p.capsule(mid[0], mid[1], m[0], m[1], 1.3, 1.0, GUNM);
    // short bayonet
    const tip = lerp(m, b, 0.1);
    p.capsule(m[0] - 3, m[1], m[0] + 1, m[1], 0.6, 0.5, STEEL);
    void tip;
  }

  armDraw(p, s.armNear, KHAKI, SKIN);

  // head: big, bright face, short dark hair at the back
  const hair = rotOff(-2.6, -4.2, th);
  p.ellipse(C[0], C[1], 6.4, 6.6, FACE);
  p.ellipse(C[0] + hair[0], C[1] + hair[1], 4.6, 2.8, HAIR);
  const ear = rotOff(-5.6, 1, th);
  p.ellipse(C[0] + ear[0], C[1] + ear[1], 1.3, 1.9, SKIN_FAR);
  const nose0 = rotOff(4.2, 2.6, th);
  const nose1 = rotOff(5.6, 4.6, th);
  p.capsule(C[0] + nose0[0], C[1] + nose0[1], C[0] + nose1[0], C[1] + nose1[1], 1.4, 1.1, SKIN);
  faceDraw(p, C, th, s.dead ? DEAD_FACE : LIVE_FACE);

  if (s.helmet === null) helmetDraw(p, C[0] + 0.2, C[1] - 0.2);
  else helmetDraw(p, s.helmet[0], s.helmet[1]);

  return p;
}

function outlineBody(p: Pix): Pix {
  return p.outline();
}

/** Star-shaped muzzle flash, no outline. White core, yellow, orange, dark red edge. */
function drawFlash(p: Pix, m: V, f: number): void {
  const cx = m[0] + 4;
  const cy = m[1];
  const outer = 4 + f * 2.2;
  const pts: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 === 0 ? outer : outer * 0.45;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8]);
  }
  p.poly(pts, FIRE, { shade: 1 });
  p.poly(pts.map(([x, y]) => [cx + (x - cx) * 0.6, cy + (y - cy) * 0.6] as [number, number]), FIRE, { shade: 3 });
  p.ellipse(cx, cy, 1.8 + f * 0.6, 1.4 + f * 0.4, [0xfff4a0, 0xfff4a0, 0xfffde0, 0xffffff, 0xffffff], { dither: false });
}

/** Draws one soldier frame. Shifts the skeleton by OX, outlines the body, then adds the flash. */
function drawSoldier(s0: Skel): Pix {
  const s = mapSkel(s0, (v) => [v[0] + OX, v[1]]);
  const p = drawBody(s);
  outlineBody(p);
  if (s.flash > 0 && s.rifle) drawFlash(p, s.rifle[1], s.flash);
  return p;
}

// ---- death ----

function rot(v: V, o: V, th: number): V {
  const dx = v[0] - o[0];
  const dy = v[1] - o[1];
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [o[0] + dx * c - dy * s, o[1] + dx * s + dy * c];
}

export function mapSkel(s: Skel, f: (v: V) => V): Skel {
  const m = (l: Leg): Leg => ({ hip: f(l.hip), knee: f(l.knee), ankle: f(l.ankle) });
  const a = (r: Arm): Arm => ({ sh: f(r.sh), el: f(r.el), wr: f(r.wr) });
  return {
    ...s,
    H: f(s.H),
    N: f(s.N),
    C: f(s.C),
    legFar: m(s.legFar),
    legNear: m(s.legNear),
    armFar: a(s.armFar),
    armNear: a(s.armNear),
    rifle: s.rifle ? [f(s.rifle[0]), f(s.rifle[1])] : null,
    helmet: s.helmet ? f(s.helmet) : null,
  };
}

function skelPoints(s: Skel): V[] {
  return [s.H, s.N, s.C, s.legFar.hip, s.legFar.knee, s.legFar.ankle, s.legNear.knee, s.legNear.ankle, s.armFar.el, s.armFar.wr, s.armNear.el, s.armNear.wr];
}

export interface DieSpec {
  th: number; // fall angle about the hip (0 upright, -PI/2 flat on the back)
  raise: number; // 0..1 arms flying up
  helmet: V | null; // loose helmet centre (unshifted px)
  rifle: [V, V] | null; // loose rifle (unshifted px)
  flash?: number;
  dead: boolean;
}

export function dieSkel(base: Skel, d: DieSpec): Skel {
  let s = mapSkel(base, (v) => rot(v, base.H, d.th));
  if (d.raise > 0) {
    const u = d.raise;
    const sh = s.armNear.sh;
    const shF = s.armFar.sh;
    s = {
      ...s,
      armNear: { sh, el: lerp(s.armNear.el, [sh[0] + 3, sh[1] - 6], u), wr: lerp(s.armNear.wr, [sh[0] + 5, sh[1] - 12], u) },
      armFar: { sh: shF, el: lerp(s.armFar.el, [shF[0] - 3, shF[1] - 6], u), wr: lerp(s.armFar.wr, [shF[0] - 6, shF[1] - 11], u) },
    };
  }
  // ground contact: lowest point sits on GROUND
  let maxY = -Infinity;
  for (const v of skelPoints(s)) maxY = Math.max(maxY, v[1]);
  const dy = GROUND - maxY;
  s = mapSkel(s, (v) => [v[0], v[1] + dy]);
  return { ...s, th: d.th, helmet: d.helmet, rifle: d.rifle, flash: d.flash ?? 0, dead: d.dead };
}

// ---- frames ----

function dieFrames(): Pix[] {
  const base = stand(IDLE);
  const N = base.N;
  // helmet arc: pops up, apex, lands on the ground and rests (rim on GROUND)
  const restY = GROUND + 1;
  const specs: DieSpec[] = [
    { th: -0.12, raise: 0, helmet: null, rifle: [[N[0] - 9, N[1] + 8], [N[0] + 18, N[1] + 3]], dead: false }, // hit: stagger
    { th: -0.4, raise: 0.9, helmet: [N[0] + 9, N[1] - 14], rifle: [[N[0] - 12, N[1] - 4], [N[0] + 8, N[1] - 22]], dead: false },
    { th: -0.85, raise: 0.6, helmet: [N[0] + 16, N[1] - 22], rifle: [[N[0] + 2, N[1] - 20], [N[0] + 22, N[1] - 30]], dead: true },
    { th: -1.25, raise: 0.3, helmet: [N[0] + 24, N[1] - 6], rifle: [[N[0] + 14, N[1] - 18], [N[0] + 34, N[1] - 24]], dead: true },
    { th: -1.5, raise: 0.1, helmet: [N[0] + 28, restY - 8], rifle: [[N[0] + 24, N[1] - 14], [N[0] + 42, N[1] - 6]], dead: true },
    { th: -1.57, raise: 0, helmet: [N[0] + 28, restY], rifle: null, dead: true },
    { th: -1.57, raise: 0, helmet: [N[0] + 28, restY], rifle: null, dead: true },
  ];
  // keep loose helmet and rifle inside the frame (4px margin)
  const inside = (v: V): V => [Math.min(SOLDIER_FRAME_W - 5, Math.max(4, v[0])), Math.max(4, v[1])];
  return specs.map((d0, i) => {
    const d: DieSpec = {
      ...d0,
      helmet: d0.helmet ? inside(d0.helmet) : null,
      rifle: d0.rifle ? [inside(d0.rifle[0]), inside(d0.rifle[1])] : null,
    };
    const pix = drawSoldier(dieSkel(base, d));
    if (i === 0) pix.tint(0xffffff, 0.7);
    return pix;
  });
}

/** Pure frame set for bakeSheet. Anim row order is the object key order. */
export function buildSoldierFrames(): Record<string, Pix[]> {
  const idle = [0, 0.5, 1, 0.5].map((b) => drawSoldier(stand({ ...IDLE, breath: -b })));
  const walk = Array.from({ length: 8 }, (_, k) => drawSoldier(stand(walkPose(k))));
  const aim = [0, 0.5].map((b) => drawSoldier(stand({ ...AIM, breath: -b })));
  const shoot = [
    drawSoldier(stand({ ...AIM, recoil: 2, flash: 3 })),
    drawSoldier(stand({ ...AIM, recoil: 1, flash: 1.5 })),
    drawSoldier(stand({ ...AIM, recoil: 0.2, flash: 0 })),
  ];
  const hit = [drawSoldier(stand(IDLE)).tint(0xffffff, 0.85)];
  return { idle, walk, aim, shoot, die: dieFrames(), hit };
}
