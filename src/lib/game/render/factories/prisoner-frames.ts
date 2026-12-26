import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

// Rescued prisoner: a young village mechanic (presentation only). Pure: no three.
// 24 x 36 px, drawn from the front. Short dark hair with an orange headband, a green work apron over
// a white t-shirt, rolled denim trousers and sandals. Feet on the bottom row (y 35), centred on x 12.
// Tied frames have a short bamboo post on the left with rope round the arms and body. The freed frames
// have the rope on the ground and no post. The run frames swing the arms and legs.

export const PRISONER_FRAME_W = 24;
export const PRISONER_FRAME_H = 36;
export const PRISONER_TIED_FRAMES = 4;
export const PRISONER_FREED_FRAMES = 3;
export const PRISONER_RUN_FRAMES = 6;

const INK = 0x120c14;
// warm brown skin, lit so the face reads against the dark hair
const SKIN: Ramp = [0x5a2e22, 0x8a4e30, 0xb87444, 0xd89a60, 0xf4c088];
const HAIR: Ramp = [0x120c14, 0x1e1420, 0x2e2030, 0x4a3646, 0x6a5060];
const SHIRT: Ramp = [0x6a6a78, 0x9a9aa8, 0xc4c4d0, 0xe6e6ee, 0xffffff];
const APRON: Ramp = [0x1e3a24, 0x2e5a34, 0x468046, 0x62a058, 0x8ac070];
const DENIM: Ramp = [0x1a2238, 0x2a3a5a, 0x3e5a80, 0x5e7ea8, 0x86a4c8];
const LEATHER: Ramp = RAMPS.leather;
const BAND: Ramp = [0x7a2a10, 0xc0501c, 0xf08a30, 0xffb050, 0xffd080];
const ROPE: Ramp = [0x4a2e10, 0x7a5020, 0xa87a40, 0xc89a58, 0xf0d090];
const BAMBOO: Ramp = [0x2a3a14, 0x46602a, 0x6a8a40, 0x94b458, 0xc0d878];
const EYE = INK;
const MOUTH = 0x5a2222;
const MOUTH_IN = 0xc04848;

interface Pose {
  /** Vertical bob of the upper body, in px (negative is up). */
  bob: number;
  /** Head offset in px. */
  headDx: number;
  headDy: number;
  /** Eyes look this many px (-1 left, 1 right). */
  look: -1 | 0 | 1;
  mouth: 'shut' | 'open' | 'smile';
  /** Arm ends: [x, y] of the hands. Left is the figure's left (screen left). */
  handL: [number, number];
  handR: [number, number];
  /** Legs: foot offsets in px for the left and right leg. */
  footL: number;
  footR: number;
  /** Knee lift on the right leg, in px. */
  liftR: number;
  post: boolean;
  rope: boolean;
  /** Rope lying on the ground (freed). */
  ropeOnGround: boolean;
}

const STAND: Pose = {
  bob: 0, headDx: 0, headDy: 0, look: 0, mouth: 'shut',
  handL: [5, 22], handR: [19, 22], footL: 0, footR: 0, liftR: 0,
  post: true, rope: true, ropeOnGround: false,
};

function figure(pose: Pose): Pix {
  const p = new Pix(PRISONER_FRAME_W, PRISONER_FRAME_H);
  const b = pose.bob;
  const cx = 12;

  // bamboo post behind the prisoner (tied only)
  if (pose.post) {
    p.rect(1, 6, 3, 30, BAMBOO[2]);
    p.rect(1, 6, 1, 30, BAMBOO[1]);
    p.rect(3, 6, 1, 30, BAMBOO[3]);
    p.rect(1, 14, 3, 1, BAMBOO[1]);
    p.rect(1, 26, 3, 1, BAMBOO[1]);
  }

  // legs: rolled denim cuffs and sandals
  const hipY = 24;
  const kneeY = 30;
  const legs: [number, number, number][] = [[10, pose.footL, 0], [14, pose.footR, pose.liftR]];
  for (const [hx, dx, lift] of legs) {
    const footX = hx + dx - 1;
    const footY = 33 - lift;
    // rolled denim to mid-shin, then a little bare shin above the sandal
    p.capsule(hx, hipY, hx + dx * 0.4, kneeY, 2.1, 1.9, DENIM);
    p.rect(hx + dx * 0.4 - 2, kneeY - 1, 4, 1, DENIM[4]); // the roll
    p.capsule(hx + dx * 0.4, kneeY, footX + 1.5, footY, 1.5, 1.3, SKIN);
    p.rect(footX - 1, footY + 1, 5, 2, LEATHER[2]); // sandal sole and strap
    p.px(footX - 1, footY + 1, LEATHER[4]);
  }

  // torso: white t-shirt and green apron
  p.ellipse(cx, 18 + b, 4.6, 5.2, SHIRT);
  p.box(9, 16 + b, 6, 12, APRON);
  p.rect(10, 22 + b, 4, 2, APRON[1]); // pocket
  p.rect(10, 16 + b, 4, 1, APRON[4]); // bib top

  // neck and head
  p.rect(11, 11 + b, 2, 2, SKIN[2]);
  const hx = cx + pose.headDx;
  const hy = 8 + b + pose.headDy;
  p.ellipse(hx, hy, 4.4, 4.8, SKIN);
  p.ellipse(hx, hy - 3.8, 4.5, 2.4, HAIR); // short hair on top
  p.rect(hx - 4, hy - 2, 2, 2, HAIR[1]); // side hair
  p.rect(hx + 2, hy - 2, 2, 2, HAIR[1]);
  p.rect(hx - 4, hy - 1, 9, 1, BAND[1]); // headband
  p.rect(hx - 4, hy - 1, 9, 1, BAND[2]);
  p.px(hx - 4, hy - 1, BAND[0]);
  p.px(hx + 4, hy - 1, BAND[0]);
  const ex = pose.look;
  if (pose.mouth !== 'open') {
    p.px(hx - 2 + ex, hy + 1, EYE).px(hx + 1 + ex, hy + 1, EYE);
  } else {
    p.px(hx - 2 + ex, hy + 1, EYE).px(hx + 1 + ex, hy + 1, EYE);
  }
  if (pose.mouth === 'open') {
    p.rect(hx - 1, hy + 3, 3, 2, MOUTH);
    p.px(hx, hy + 3, MOUTH_IN);
  } else if (pose.mouth === 'smile') {
    p.px(hx - 1, hy + 3, MOUTH).px(hx, hy + 4, MOUTH).px(hx + 1, hy + 4, MOUTH).px(hx + 2, hy + 3, MOUTH);
  } else {
    p.rect(hx - 1, hy + 3, 3, 1, MOUTH);
  }

  // arms: short white sleeves, then skin to the hands
  const shL: [number, number] = [7, 16 + b];
  const shR: [number, number] = [17, 16 + b];
  p.capsule(shL[0], shL[1], pose.handL[0], pose.handL[1], 1.5, 1.3, SHIRT);
  p.capsule(shR[0], shR[1], pose.handR[0], pose.handR[1], 1.5, 1.3, SHIRT);
  p.ellipse(pose.handL[0], pose.handL[1], 1.4, 1.4, SKIN);
  p.ellipse(pose.handR[0], pose.handR[1], 1.4, 1.4, SKIN);

  if (pose.rope) {
    // rope round the body and the arms
    p.line(7, 19 + b, 17, 22 + b, ROPE[2]);
    p.line(7, 20 + b, 17, 23 + b, ROPE[1]);
    p.line(7, 21 + b, 17, 24 + b, ROPE[3]);
    p.rect(5, 18 + b, 4, 1, ROPE[1]);
    p.rect(16, 21 + b, 4, 1, ROPE[1]);
    // tail of the rope to the post
    p.line(4, 17 + b, 7, 19 + b, ROPE[2]);
  }
  if (pose.ropeOnGround) {
    // the cut rope lies in the dirt around the feet
    p.line(3, 34, 8, 33, ROPE[2]).line(14, 34, 21, 34, ROPE[1]).px(18, 33, ROPE[3]);
  }

  return p.outline(INK);
}

const TIED: Pose[] = [
  { ...STAND },
  // struggles: a shove back, eyes to the left
  { ...STAND, bob: 0, headDx: -1, look: -1, handL: [5, 21], handR: [19, 21] },
  // leans to the right and looks round
  { ...STAND, headDx: 1, look: 1, mouth: 'shut', footL: -1, handR: [19, 21] },
  // pulls at the rope, mouth open
  { ...STAND, bob: 1, mouth: 'open', headDy: 1, handL: [5, 23], handR: [19, 23] },
];

const FREED: Pose[] = [
  // rope falls off, arms still low, shaking off the rope
  { ...STAND, post: false, rope: false, ropeOnGround: true, handL: [4, 24], handR: [20, 24], mouth: 'open' },
  // both arms up, a cheer
  { ...STAND, post: false, rope: false, ropeOnGround: true, handL: [3, 9], handR: [21, 9], mouth: 'smile', bob: -1 },
  // arms high, a small hop
  { ...STAND, post: false, rope: false, ropeOnGround: true, handL: [2, 6], handR: [22, 6], mouth: 'smile', bob: -2, footL: -1, footR: 1 },
];

/** Run cycle: the arms and legs swing against each other. */
// per frame: stride (+1 left leg forward, -1 right leg forward), arm swing, and bob. Six distinct frames.
const RUN_CYCLE: [number, number, number][] = [
  [1, -1, 0],
  [0, 0, 1],
  [-1, 1, 0],
  [-1, 1, 1],
  [0, 0, 0],
  [1, -1, 1],
];

function runPose(i: number): Pose {
  const [stride, swing, bob] = RUN_CYCLE[i];
  return {
    ...STAND, post: false, rope: false,
    bob,
    mouth: 'open',
    handL: [6 - swing, 22 + (swing < 0 ? -1 : 0)],
    handR: [18 + swing, 22 + (swing > 0 ? -1 : 0)],
    footL: 2 * stride,
    footR: -2 * stride,
    liftR: stride < 0 ? 1 : 0,
  };
}

export function buildPrisonerFrames(): Record<'tied' | 'freed' | 'run', Pix[]> {
  return {
    tied: TIED.map(figure),
    freed: FREED.map(figure),
    run: Array.from({ length: PRISONER_RUN_FRAMES }, (_, i) => figure(runPose(i))),
  };
}
