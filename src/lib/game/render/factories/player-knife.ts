// Knife swing for the player torso: the near arm, a short parang and the slash smear.
// Pure pixel code: no three, no DOM. Same frame space as drawGunAssembly (64x56, facing right,
// shoulder at 38,31). It draws no body: player-frames.ts draws the body first and the knife over it.
// The smear is drawn in its own call so the outline pass runs before it (no dark rim round the arc).

import { Pix, RAMPS } from '../pixel/pix.js';
import type { HeroSkin } from './heroes/skin.js';

/** Frames in the knife anim: wind-up, slash, hit, recover. */
export const KNIFE_FRAMES = 4;

const SHOULDER_X = 38;
const SHOULDER_Y = 31;
const BLADE_LEN = 12;

/** Smear colours: pale blue outer arc, white core. */
const SMEAR_RAMP = [0x9ad8f4, 0xc8ecff, 0xffffff];

interface KnifePose {
  elbow: [number, number];
  hand: [number, number];
  /** Blade direction in degrees, counter-clockwise from facing-forward (positive is up). */
  deg: number;
}

const POSES: readonly KnifePose[] = [
  // 0 wind-up: arm drawn back under the chin, blade up behind the head (clear of the face)
  { elbow: [31, 30], hand: [23, 24], deg: 115 },
  // 1 slash: arm forward and up, blade up-forward
  { elbow: [43, 26], hand: [47, 21], deg: 62 },
  // 2 hit: arm fully extended forward, blade forward and a little down
  { elbow: [43, 31], hand: [48, 31], deg: -8 },
  // 3 recover: arm low in front, blade down-forward
  { elbow: [42, 36], hand: [46, 40], deg: -58 },
];

/** Near arm, hand, grip, guard and blade. No smear. */
export function drawKnifeArm(p: Pix, skin: HeroSkin, frame: number): void {
  const pose = POSES[clampFrame(frame)];
  const { sleeve, forearm } = skin.arm;
  const [ex, ey] = pose.elbow;
  const [hx, hy] = pose.hand;
  // upper arm (sleeve) from the shoulder to the elbow, forearm from the elbow to the hand
  p.capsule(SHOULDER_X, SHOULDER_Y, ex, ey, 3.4, 2.9, sleeve);
  p.capsule(ex, ey, hx, hy, 2.3, 1.9, forearm);
  // blade direction and its perpendicular (the cutting edge is the +n side)
  const rad = (pose.deg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = -Math.sin(rad);
  const nx = -dy;
  const ny = dx;
  // grip in the fist, guard, then the blade
  p.capsule(hx - dx * 1.5, hy - dy * 1.5, hx + dx * 0.5, hy + dy * 0.5, 1.2, 1.2, RAMPS.leather);
  p.ellipse(hx, hy, 2.0, 2.0, forearm, { dither: false });
  const gx = hx + dx * 2.0;
  const gy = hy + dy * 2.0;
  p.line(Math.round(gx + nx * 2), Math.round(gy + ny * 2), Math.round(gx - nx * 2), Math.round(gy - ny * 2), RAMPS.leather[2]);
  // blade: broad near the hand, tapering to a point
  const bx = hx + dx * 2.5;
  const by = hy + dy * 2.5;
  const at = (along: number, side: number): [number, number] => [bx + dx * along + nx * side, by + dy * along + ny * side];
  const L = BLADE_LEN;
  p.poly(
    [at(0, -1.0), at(L * 0.55, -2.1), at(L, 0), at(L * 0.45, 0.9), at(0, 1.0)],
    RAMPS.steel,
    { shade: 3 },
  );
  // cutting edge (bright, the +n side) and the spine (dark, the -n side)
  const [tx, ty] = at(L, 0);
  const [ax, ay] = at(L * 0.55, -2.1);
  p.line(Math.round(ax), Math.round(ay), Math.round(tx), Math.round(ty), RAMPS.steel[4]);
  const [sx, sy] = at(0, -1.0);
  p.line(Math.round(sx), Math.round(sy), Math.round(ax), Math.round(ay), RAMPS.steel[1]);
}

/** Slash smear: a tapered pale crescent swept by the blade. Empty on the wind-up and recover frames. */
export function drawKnifeSmear(p: Pix, frame: number): void {
  const i = clampFrame(frame);
  if (i === 1) {
    drawCrescent(p, 125, -8, 21, 7, SMEAR_RAMP[1]);
    drawCrescent(p, 118, -2, 18.5, 3.5, SMEAR_RAMP[2]);
  } else if (i === 2) {
    drawCrescent(p, 55, -30, 22, 3.5, SMEAR_RAMP[1]);
    drawCrescent(p, 50, -26, 20, 1.5, SMEAR_RAMP[2]);
  }
}

/** Both parts of the knife: the arm and blade, then the smear. Use the split functions when an outline pass sits between them. */
export function drawKnifeAssembly(p: Pix, skin: HeroSkin, frame: number): void {
  drawKnifeArm(p, skin, frame);
  drawKnifeSmear(p, frame);
}

/**
 * A crescent around the shoulder: outer radius R, from angle a0 to a1 (degrees, counter-clockwise).
 * Its thickness is w at the middle and zero at both ends, so it tapers.
 */
function drawCrescent(p: Pix, a0: number, a1: number, R: number, w: number, color: number): void {
  const N = 14;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    const thick = w * Math.pow(Math.sin(Math.PI * t), 0.7);
    outer.push([SHOULDER_X + Math.cos(a) * R, SHOULDER_Y - Math.sin(a) * R]);
    inner.push([SHOULDER_X + Math.cos(a) * (R - thick), SHOULDER_Y - Math.sin(a) * (R - thick)]);
  }
  p.poly([...outer, ...inner.reverse()], [color], { shade: 0 });
}

function clampFrame(frame: number): number {
  return Math.max(0, Math.min(KNIFE_FRAMES - 1, Math.floor(frame)));
}
