import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';
import {
  OX, GROUND, IDLE, stand, legDraw, armDraw, faceDraw, rotOff, LIVE_FACE, DEAD_FACE,
  FACE, HAIR, SKIN, SKIN_FAR, KHAKI, KHAKI_FAR, BOOT, BOOT_FAR, mapSkel, dieSkel,
  SOLDIER_FRAME_W, SOLDIER_FRAME_H,
  type Skel, type DieSpec,
} from './soldier-frames.js';

// Grenadier sprite frames. Pure: no three. Same 80x52 frame as the rifle soldier, facing RIGHT,
// feet at the bottom centre (frame x 40). It differs at 1x: no rifle, a dark red beret, a wide
// green-brown satchel across the chest with grenades on top, and a stockier body.

type V = [number, number];
type Arm = [V, V]; // [elbow, wrist], offsets from the neck (unshifted px)

export const THROWER_FRAME_W = SOLDIER_FRAME_W;
export const THROWER_FRAME_H = SOLDIER_FRAME_H;

const INK = 0x120c14;
const BERET: Ramp = [0x2a0608, 0x4a0e12, 0x6e1a1c, 0x94282a, 0xb83c34];
const SATCHEL: Ramp = [0x1c1a0c, 0x33301a, 0x4e4a28, 0x6e6838, 0x8e8650];
const SATCHEL_STRAP: Ramp = [0x14120a, 0x26240f, 0x3c3a1c, 0x56522c, 0x706c40];
/** The grenade in the thrower's hand, and the grenade it throws: dark red, not the hero's olive. */
const GREN: Ramp = [0x2a050a, 0x4a0c12, 0x6a1a1e, 0x8a2c28, 0xa84438];
const STEEL: Ramp = RAMPS.steel;
const SPARK_YELLOW = 0xffe040;
const SPARK_RED = 0xff4020;

/** Grenade in hand at the wrist, and the fuse spark on the held frame. */
function grenadeDraw(p: Pix, w: V): void {
  p.ellipse(w[0], w[1] - 1, 3.1, 3.0, GREN);
  p.rect(Math.round(w[0] - 1), Math.round(w[1] - 5), 2, 1, STEEL[3]);
}

function sparkDraw(p: Pix, w: V): void {
  const x = Math.round(w[0]) + 1;
  const y = Math.round(w[1]) - 6;
  p.rect(x - 1, y - 1, 3, 3, SPARK_RED);
  p.rect(x, y - 2, 1, 5, SPARK_YELLOW);
  p.rect(x - 2, y, 5, 1, SPARK_YELLOW);
  p.px(x, y, 0xffffff);
  p.px(x + 1, y - 1, SPARK_YELLOW);
  p.px(x + 2, y, SPARK_RED);
  p.px(x + 1, y + 1, SPARK_RED);
}

/** Beret, a flat disc pulled down to one side. Loose when helmet is set. */
function beretDraw(p: Pix, cx: number, cy: number): void {
  p.ellipse(cx + 0.6, cy - 4.2, 5.8, 2.4, BERET);
  p.capsule(cx - 5.4, cy - 3.4, cx + 6.2, cy - 4.6, 0.9, 0.9, BERET);
  p.px(Math.round(cx + 5.6), Math.round(cy - 6), BERET[4]);
  p.px(Math.round(cx + 4.8), Math.round(cy - 6.6), BERET[3]);
}

/** Body, satchel, head and arms, outlined. No rifle. Grenade and spark are drawn on the hand. */
function drawThrower(s0: Skel, opts: { grenade: boolean; spark: boolean }): Pix {
  const s = mapSkel(s0, (v) => [v[0] + OX, v[1]]);
  const p = new Pix(THROWER_FRAME_W, THROWER_FRAME_H);
  const { H, N, C, th } = s;

  legDraw(p, s.legFar, KHAKI_FAR, BOOT_FAR);
  armDraw(p, s.armFar, KHAKI_FAR, SKIN_FAR);

  // stocky greatcoat: wider chest and skirt than the rifle soldier
  p.capsule(H[0], H[1] - 1, N[0], N[1] + 1, 7.4, 6.0, KHAKI);
  p.poly(
    [
      [H[0] - 7.6, H[1] - 1],
      [H[0] + 7.6, H[1] - 1],
      [H[0] + 8.2, H[1] + 6],
      [H[0] + 1, H[1] + 7.6],
      [H[0] - 7.8, H[1] + 6],
    ],
    KHAKI,
  );

  legDraw(p, s.legNear, KHAKI, BOOT);

  // satchel: a broad strap from the far shoulder to the near hip, and the pouch on the chest with three grenade tops
  p.capsule(N[0] - 4.2, N[1] + 2.5, H[0] + 4.6, H[1] - 1.5, 1.5, 1.5, SATCHEL_STRAP);
  p.box(Math.round(H[0] - 1), Math.round(H[1] - 9), 7, 5, SATCHEL);
  p.px(Math.round(H[0] + 0), Math.round(H[1] - 10), GREN[3]);
  p.px(Math.round(H[0] + 2), Math.round(H[1] - 10), GREN[3]);
  p.px(Math.round(H[0] + 4), Math.round(H[1] - 10), GREN[3]);
  p.line(Math.round(H[0] - 1), Math.round(H[1] - 7), Math.round(H[0] + 5), Math.round(H[1] - 7), SATCHEL[1]);

  // near arm: over the satchel strap, so the hand is always in front
  armDraw(p, s.armNear, KHAKI, SKIN);
  if (opts.grenade) grenadeDraw(p, s.armNear.wr);

  // head: the soldier's face, with a beret instead of the steel helmet
  const hair = rotOff(-2.6, -4.2, th);
  p.ellipse(C[0], C[1], 6.4, 6.6, FACE);
  p.ellipse(C[0] + hair[0], C[1] + hair[1], 4.6, 2.8, HAIR);
  const ear = rotOff(-5.6, 1, th);
  p.ellipse(C[0] + ear[0], C[1] + ear[1], 1.3, 1.9, SKIN_FAR);
  const nose0 = rotOff(4.2, 2.6, th);
  const nose1 = rotOff(5.6, 4.6, th);
  p.capsule(C[0] + nose0[0], C[1] + nose0[1], C[0] + nose1[0], C[1] + nose1[1], 1.4, 1.1, SKIN);
  faceDraw(p, C, th, s.dead ? DEAD_FACE : LIVE_FACE);

  if (s.helmet === null) beretDraw(p, C[0] + 0.2, C[1] - 0.2);
  else beretDraw(p, s.helmet[0], s.helmet[1]);

  p.outline(INK);
  if (opts.spark && opts.grenade) sparkDraw(p, s.armNear.wr);
  return p;
}

// ---- poses (offsets from the neck, unshifted px; + x is forward) ----

interface ThrowPose {
  lean: number; // px forward at the neck (negative leans back)
  breath: number;
  near: Arm;
  far: Arm;
  grenade: boolean;
  spark: boolean;
}

/** Holds one grenade low, at the hip, on the near side. Breathes. */
const HOLD_LOW_NEAR: Arm = [[4, 10], [5, 14.5]];
const HOLD_LOW_FAR: Arm = [[-3.5, 10], [-3, 14.5]];

function posed(q: ThrowPose): Skel {
  const s = stand({ ...IDLE, lean: q.lean, breath: q.breath });
  const N = s.N;
  const at = (o: V): V => [N[0] + o[0], N[1] + o[1]];
  return {
    ...s,
    armNear: { sh: s.armNear.sh, el: at(q.near[0]), wr: at(q.near[1]) },
    armFar: { sh: s.armFar.sh, el: at(q.far[0]), wr: at(q.far[1]) },
    rifle: null,
    helmet: null,
  };
}

const IDLE_POSE: ThrowPose = { lean: 0, breath: 0, near: HOLD_LOW_NEAR, far: HOLD_LOW_FAR, grenade: true, spark: false };

/** Wind-up: the arm goes back, then up over the shoulder, and the body leans back. */
const WINDUP_POSES: ThrowPose[] = [
  { lean: 0, breath: 0, near: [[-3, 9], [-8, 8]], far: [[3, 7], [7, 7]], grenade: true, spark: false },
  { lean: -1.5, breath: 0, near: [[-7, 2], [-12, -4]], far: [[5, 6], [10, 3]], grenade: true, spark: true },
  { lean: -2.5, breath: 0, near: [[-7, -2], [-9, -14]], far: [[5, 5], [11, 0]], grenade: true, spark: true },
];

/** Throw: the arm swings through to the front and the body leans forward. No grenade in hand. */
const THROW_POSES: ThrowPose[] = [
  { lean: 2, breath: 0, near: [[7, 5], [13, 0]], far: [[-3, 9], [-3, 14]], grenade: false, spark: false },
  { lean: 2.5, breath: 0, near: [[9, 3], [17, -3]], far: [[-3, 9], [-3, 14]], grenade: false, spark: false },
];

// ---- death: the same fall as the rifle soldier, with the beret coming off ----

function dieFrames(): Pix[] {
  const base = posed(IDLE_POSE);
  const N = base.N;
  const restY = GROUND + 1;
  const specs: DieSpec[] = [
    { th: -0.12, raise: 0, helmet: null, rifle: null, dead: false },
    { th: -0.4, raise: 0.9, helmet: [N[0] + 9, N[1] - 14], rifle: null, dead: false },
    { th: -0.85, raise: 0.6, helmet: [N[0] + 16, N[1] - 22], rifle: null, dead: true },
    { th: -1.25, raise: 0.3, helmet: [N[0] + 24, N[1] - 6], rifle: null, dead: true },
    { th: -1.5, raise: 0.1, helmet: [N[0] + 28, restY - 8], rifle: null, dead: true },
    { th: -1.57, raise: 0, helmet: [N[0] + 28, restY], rifle: null, dead: true },
    { th: -1.57, raise: 0, helmet: [N[0] + 28, restY], rifle: null, dead: true },
  ];
  const inside = (v: V): V => [Math.min(THROWER_FRAME_W - 5, Math.max(4, v[0])), Math.max(4, v[1])];
  return specs.map((d0, i) => {
    const d: DieSpec = { ...d0, helmet: d0.helmet ? inside(d0.helmet) : null };
    const pix = drawThrower(dieSkel(base, d), { grenade: false, spark: false });
    if (i === 0) pix.tint(0xffffff, 0.7);
    return pix;
  });
}

/** Pure frame set for bakeSheet. Anim row order is the object key order. */
export function buildThrowerFrames(): Record<string, Pix[]> {
  const idle = [0, 0.5, 1, 0.5].map((b) => drawThrower(posed({ ...IDLE_POSE, breath: -b }), { grenade: true, spark: false }));
  const windup = WINDUP_POSES.map((q) => drawThrower(posed(q), { grenade: q.grenade, spark: q.spark }));
  const throwAnim = THROW_POSES.map((q) => drawThrower(posed(q), { grenade: q.grenade, spark: q.spark }));
  const hit = [drawThrower(posed(IDLE_POSE), { grenade: true, spark: false }).tint(0xffffff, 0.85)];
  return { idle, windup, throw: throwAnim, die: dieFrames(), hit };
}
