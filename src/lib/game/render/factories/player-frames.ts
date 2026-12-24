// Pure pixel frames for the player commando. No three.js, no DOM (scripts/sprite-sheet.ts can load it).
// Frame: 64x56, feet at the bottom centre (x=32, y=56), facing right. Gun barrel centreline at y=41
// (15px above the feet), muzzle tip at x=52 (20px right of centre).
// Layers: LEGS (own sprite), TORSO (own sprite, includes head, arms, gun), FLASH (22x16, own sheet).

import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

export const FRAME_W = 64;
export const FRAME_H = 56;
export const FLASH_W = 22;
export const FLASH_H = 16;
/** Aim-up flash sheet: 16x16 frames, bottom centre sits on the raised muzzle. */
export const FLASH_UP_W = 16;
export const FLASH_UP_H = 16;

const CX = 32;
/** Muzzle tip in frame pixels. */
export const MUZZLE_X = 52;
export const MUZZLE_Y = 41;
/** Horizontal recoil in px for shoot frames 0..2 (gun kicks back, then recovers). */
export const SHOOT_KICK = [-2, -1, 0] as const;
/** Upward torso offset in px for run frames 0..7 (lowest at contact, highest at passing). */
export const RUN_BOB = [0, 1, 2, 1, 0, 1, 2, 1] as const;
/** Aim-up muzzle tip in frame pixels (gun barrel centre column 44, tip row 20). */
export const AIM_MUZZLE_X = 44;
export const AIM_MUZZLE_Y = 20;
/** Downward recoil in px for aim-up shoot frames 0..2 (the gun pushes down as it fires). */
export const AIM_SHOOT_KICK = [2, 1, 0] as const;

// Local ramps. Shadows drift to purple, lights to warm yellow.
const HAIR: Ramp = [0x1e1014, 0x3a2418, 0x5e3a22, 0x84562e, 0xa87a46];
const TROUSER: Ramp = [0x1a2030, 0x2c3648, 0x4a5a72, 0x6e7f96, 0x9aa8bc];
const TROUSER_FAR: Ramp = [0x101420, 0x1a2030, 0x2c3648, 0x3e4a60, 0x56647a];
// Far-leg knee pad: dark blue-grey, not lime.
const KNEE_FAR: Ramp = [0x141a28, 0x243044, 0x384860, 0x4e6078, 0x6a7e96];
const BOOT_FAR: Ramp = [0x1a1020, 0x2a1a18, 0x4a2a22, 0x6a3a2a, 0x84503a];
const SKIN_FAR: Ramp = [0x3a2034, 0x5e3a3a, 0x8a5a54, 0xb0806a, 0xd4a88a];
const WHITE: Ramp = [0x3a3a5a, 0x7a7a94, 0xb4b4c4, 0xdcdce6, 0xfafaff];
const OUT = 0x120c14;
const EYE_WHITE = 0xf4f4f4;

const PALETTE_FACE = { K: OUT, W: EYE_WHITE, S: 0xd4a88a, D: 0x8a5a54 };

// Two-joint leg IK. Hip to ankle, knee bends forward (+x).
const THIGH = 7;
const SHIN = 6.5;

function ik(hx: number, hy: number, ax: number, ay: number): [number, number] {
  const dx = ax - hx;
  const dy = ay - hy;
  let d = Math.hypot(dx, dy);
  d = Math.max(1, Math.min(THIGH + SHIN - 0.05, d));
  const ux = dx / Math.hypot(dx, dy || 1e-9);
  const uy = dy / Math.hypot(dx, dy || 1e-9);
  const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
  const mx = hx + ux * a;
  const my = hy + uy * a;
  const sgn = -uy >= 0 ? 1 : -1;
  return [mx + sgn * -uy * h, my + sgn * ux * h];
}

function drawLeg(p: Pix, hx: number, hy: number, ax: number, ay: number, far: boolean): void {
  const [kx, ky] = ik(hx, hy, ax, ay);
  const trousers = far ? TROUSER_FAR : TROUSER;
  const boot = far ? BOOT_FAR : RAMPS.leather;
  p.capsule(hx, hy, kx, ky, 3.4, 2.9, trousers);
  p.capsule(kx, ky, ax, ay, 2.9, 2.4, trousers);
  p.ellipse(kx, ky, 2.3, 2.1, far ? KNEE_FAR : RAMPS.olivePaint, { dither: false });
  // small boot, 8x5, toe points right
  p.poly([[ax - 3, ay], [ax + 3, ay], [ax + 5, ay + 3], [ax + 5, ay + 4], [ax - 3, ay + 4]], boot);
  p.rect(ax - 3, ay + 4, 8, 1, boot[0]);
}

interface LegPose {
  nx: number; ny: number;
  fx: number; fy: number;
  bob: number;
}

const HIP_Y = 42;
const GROUND_Y = 51;

function drawLegs(pose: LegPose): Pix {
  const p = new Pix(FRAME_W, FRAME_H);
  const hy = HIP_Y - pose.bob;
  // pelvis block under the belt, then the two legs
  p.poly([[24, 41 - pose.bob], [38, 41 - pose.bob], [37, 45 - pose.bob], [25, 45 - pose.bob]], TROUSER);
  drawLeg(p, 29, hy, pose.fx, pose.fy, true);
  drawLeg(p, 33, hy, pose.nx, pose.ny, false);
  return p.outline();
}

/** Run-cycle ankle for one leg at phase phi in [0,1). Stance slides back, swing lifts and kicks back. */
function runAnkle(phiIn: number, hipX: number): [number, number] {
  const phi = phiIn - Math.floor(phiIn); // wrap to [0,1)
  const x = hipX + 8 * Math.cos(2 * Math.PI * phi);
  const lift = phi < 0.5 ? 0 : 9 * Math.sin(2 * Math.PI * (phi - 0.5));
  return [x, GROUND_Y - lift];
}

export function buildPlayerLegsFrames(): Record<string, Pix[]> {
  const idle = drawLegs({ nx: 33, ny: GROUND_Y, fx: 29, fy: GROUND_Y, bob: 0 });
  const run: Pix[] = [];
  for (let i = 0; i < 8; i++) {
    const phi = i / 8;
    const [nx, ny] = runAnkle(phi, 33);
    const [fx, fy] = runAnkle(phi + 0.5, 29);
    run.push(drawLegs({ nx, ny, fx, fy, bob: RUN_BOB[i] }));
  }
  const jumpUp = drawLegs({ nx: 38, ny: 45, fx: 30, fy: 46, bob: 0 });
  const fall = drawLegs({ nx: 40, ny: GROUND_Y, fx: 21, fy: GROUND_Y, bob: 0 });
  return { idle: [idle], run, jumpUp: [jumpUp], fall: [fall] };
}

// ---------- torso (head, vest, arms, gun) ----------

interface TorsoPose {
  bob: number;
  kick: number;
  flutter: number;
}

const HEAD_X = 23;
const HEAD_Y = 12;
const HEAD_ROWS = [
  '....dHH.dHH.....',
  '..dHHhHHHhHHd...',
  '.dHHhhHHhhHHHHd.',
  '.dHHHhHHHhHHHHHd',
  'dHHHHHHHHHHHdHHd',
  'rRRRROOOOOORRRR.',
  'rrRRRRRRRRRRRRr.',
  'dHHtsSSSSSSSSS..',
  'dHssSSSSKKKSKK..',
  '.dtSsSSSWWKSWK..',
  '.dsSsSSSWWKSWK..',
  '..tssSSSSSSSSSS.',
  '...tsSSSSSStSSS.',
  '...ttsSSSSSSSS..',
  '....tssSSKKKS...',
  '.....ttssSSSs...',
];
const HEAD_PALETTE = {
  H: 0x5e3a22, h: 0x94643a, d: 0x34201a,
  R: 0xd8322a, r: 0x8a1a2a, O: 0xff7a4a,
  S: 0xf6c796, s: 0xdc9a6c, t: 0xa8644c,
  W: 0xffffff, K: 0x1a1016,
};
const VEST: Ramp = [0x3a2030, 0x6a3a22, 0x9a5a2e, 0xc47a3a, 0xe8a050];
const SLEEVE_DARK = [OUT];

// Aim-up head: the eyes move up one row (rows 7..9), so the commando looks up along the barrel.
const HEAD_ROWS_UP = [
  '....dHH.dHH.....',
  '..dHHhHHHhHHd...',
  '.dHHhhHHhhHHHHd.',
  '.dHHHhHHHhHHHHHd',
  'dHHHHHHHHHHHdHHd',
  'rRRRROOOOOORRRR.',
  'rrRRRRRRRRRRRRr.',
  'dHHtsSSKKKSKKSS.',
  'dHssSSSWWKSWKS..',
  '.dtSsSSSSSSSSS..',
  '.dsSsSSSWWKSWK..',
  '..tssSSSSSSSSSS.',
  '...tsSSSSSStSSS.',
  '...ttsSSSSSSSS..',
  '....tssSSKKKS...',
  '.....ttssSSSs...',
];

function drawHead(p: Pix, flutter: number, lookUp = false): void {
  // bandana tails stream back from the back of the bandana row (y 17..21)
  p.poly([[23, 17], [13, 14 + flutter], [7, 16 + flutter], [12, 18], [23, 19]], RAMPS.vestRed);
  p.poly([[23, 19], [11, 20 - flutter], [5, 23 - flutter], [11, 23], [23, 21]], RAMPS.vestRed);
  p.line(7, 16 + flutter, 12, 18, 0x4a1230);
  p.bitmap(HEAD_X, HEAD_Y, lookUp ? HEAD_ROWS_UP : HEAD_ROWS, HEAD_PALETTE);
}

function drawBody(p: Pix, pose: TorsoPose, aim = false): void {
  // far arm: behind the body. Horizontal: reaches forward to the foregrip. Aim-up: raised behind the head.
  if (aim) {
    p.capsule(26, 31, 28, 25, 2.4, 2.1, SKIN_FAR);
  } else {
    p.capsule(26, 31, 32, 38, 2.4, 2.1, SKIN_FAR);
    p.capsule(32, 38, 39, 41, 2.1, 1.9, SKIN_FAR);
  }
  // rounded shoulders, 15px wide tapering to a 12px waist at y=40
  p.poly(
    [[24, 28], [38, 28], [39, 31], [38, 36], [37, 40], [25, 40], [24, 36], [23, 31]],
    WHITE,
  );
  // shirt V at the collar
  p.poly([[29, 28], [33, 28], [31, 32]], WHITE, { shade: 4 });
  // vest panels with richer tan and shading
  p.poly([[23, 30], [28, 29], [29, 40], [25, 40], [23, 36]], VEST);
  p.poly([[34, 29], [39, 30], [39, 36], [37, 40], [33, 40]], VEST);
  p.line(28, 29, 29, 40, 0x1e1018);
  p.line(34, 29, 33, 40, 0x1e1018);
  p.line(23, 31, 28, 29, 0x1e1018);
  // pouches
  p.box(24, 34, 4, 4, VEST);
  p.box(35, 34, 4, 4, VEST);
  // belt at y 40-41 with buckle
  p.rect(24, 40, 15, 2, RAMPS.leather[2]);
  p.rect(31, 40, 3, 2, RAMPS.steel[3]);
  drawHead(p, pose.flutter, aim);
}

/** Aim-up gun: arm raised with the elbow out, barrel straight up from the receiver. */
function drawGunAimAssembly(p: Pix): void {
  // near arm: sleeve up from the shoulder, skin forearm up to the grip
  p.capsule(38, 31, 44, 37, 3.4, 3.0, SLEEVE_DARK);
  p.capsule(38, 31, 44, 37, 2.6, 2.3, WHITE);
  p.capsule(44, 37, 44, 33, 2.4, 2.2, SLEEVE_DARK);
  p.capsule(44, 37, 44, 33, 1.8, 1.6, RAMPS.skin);
  // receiver (5 wide, 8 tall) and barrel (3 wide) pointing up
  p.box(41, 24, 6, 8, RAMPS.gunmetal);
  p.box(43, AIM_MUZZLE_Y, 3, 4, RAMPS.gunmetal);
  p.rect(43, AIM_MUZZLE_Y, 1, 4, RAMPS.gunmetal[4]); // lit left edge of the barrel
  p.rect(46, 24, 1, 8, RAMPS.gunmetal[1]); // shaded right edge of the receiver
  p.px(44, AIM_MUZZLE_Y, OUT); // muzzle tip
  p.px(43, 23, RAMPS.fire[3]); // orange ring at the barrel root
  // magazine behind the receiver, glove on the grip
  p.box(39, 27, 2, 5, RAMPS.gunmetal);
  p.ellipse(44.5, 33, 2.2, 2.0, RAMPS.leather, { dither: false });
}

function drawGunAssembly(p: Pix): void {
  // near arm: short white sleeve, skin forearm, dark contour, glove on the grip
  p.capsule(38, 31, 40, 36, 3.6, 3.2, SLEEVE_DARK);
  p.capsule(38, 31, 40, 36, 2.8, 2.5, WHITE);
  p.capsule(40, 36, 40, 44, 2.6, 2.2, SLEEVE_DARK);
  p.capsule(40, 36, 40, 44, 2.1, 1.9, RAMPS.skin);
  // stock, receiver (8px tall), barrel
  p.poly([[29, 37], [34, 36], [34, 45], [29, 44]], RAMPS.wood);
  p.box(34, 37, 12, 8, RAMPS.gunmetal);
  p.rect(46, 40, 7, 1, RAMPS.gunmetal[4]);
  p.rect(46, 41, 7, 1, RAMPS.gunmetal[2]);
  p.rect(45, 40, 1, 2, RAMPS.fire[3]); // orange ring at barrel root
  p.px(52, 40, OUT);
  p.px(52, 41, OUT);
  // magazine and wood foregrip
  p.box(38, 45, 3, 6, RAMPS.gunmetal);
  p.box(45, 43, 3, 4, RAMPS.wood);
  // glove on the grip
  p.ellipse(39.5, 45.5, 2.2, 2.2, RAMPS.leather, { dither: false });
  p.px(40, 44, 0x4a2a22);
}

function drawTorso(pose: TorsoPose): Pix {
  const body = new Pix(FRAME_W, FRAME_H);
  drawBody(body, pose);
  const gun = new Pix(FRAME_W, FRAME_H);
  drawGunAssembly(gun);
  // body moves with bob; gun assembly moves with bob and recoil
  const out = new Pix(FRAME_W, FRAME_H);
  out.blit(body, 0, -pose.bob);
  out.blit(gun, pose.kick, -pose.bob);
  return out.outline();
}

interface AimTorsoPose {
  bob: number;
  kick: number;
  flutter: number;
}

function drawTorsoAim(pose: AimTorsoPose): Pix {
  const body = new Pix(FRAME_W, FRAME_H);
  drawBody(body, { bob: 0, kick: 0, flutter: pose.flutter }, true);
  const gun = new Pix(FRAME_W, FRAME_H);
  drawGunAimAssembly(gun);
  const out = new Pix(FRAME_W, FRAME_H);
  out.blit(body, 0, -pose.bob);
  // the gun recoils down: kick is in px, positive moves it down
  out.blit(gun, 0, -pose.bob + pose.kick);
  return out.outline();
}

/** Aim-up torso frames: same bob and flutter cycles as the horizontal anims, gun pointing up. */
export function buildPlayerAimTorsoFrames(): Record<string, Pix[]> {
  const idle: Pix[] = [
    drawTorsoAim({ bob: 0, kick: 0, flutter: 0 }),
    drawTorsoAim({ bob: 0, kick: 0, flutter: 1 }),
    drawTorsoAim({ bob: 1, kick: 0, flutter: 2 }),
    drawTorsoAim({ bob: 1, kick: 0, flutter: 1 }),
  ];
  const run: Pix[] = [];
  const flutterRun = [0, 1, 2, 1, 0, 1, 2, 1];
  for (let i = 0; i < 8; i++) run.push(drawTorsoAim({ bob: RUN_BOB[i], kick: 0, flutter: flutterRun[i] }));
  const shoot = AIM_SHOOT_KICK.map((kick, i) => drawTorsoAim({ bob: 0, kick, flutter: 2 - i }));
  const jump = [drawTorsoAim({ bob: 0, kick: 0, flutter: 2 })];
  return { aimIdle: idle, aimRun: run, aimShoot: shoot, aimJump: jump };
}

export function buildPlayerTorsoFrames(): Record<string, Pix[]> {
  const idle: Pix[] = [
    drawTorso({ bob: 0, kick: 0, flutter: 0 }),
    drawTorso({ bob: 0, kick: 0, flutter: 1 }),
    drawTorso({ bob: 1, kick: 0, flutter: 2 }),
    drawTorso({ bob: 1, kick: 0, flutter: 1 }),
  ];
  const run: Pix[] = [];
  const flutterRun = [0, 1, 2, 1, 0, 1, 2, 1];
  for (let i = 0; i < 8; i++) run.push(drawTorso({ bob: RUN_BOB[i], kick: 0, flutter: flutterRun[i] }));
  const shoot = SHOOT_KICK.map((kick, i) => drawTorso({ bob: 0, kick, flutter: 2 - i }));
  const jump = [
    drawTorso({ bob: 0, kick: 0, flutter: 2 }),
    drawTorso({ bob: 0, kick: 0, flutter: 0 }),
  ];
  // aim-up anims share this sheet (same 64x56 frame), so one torso sprite covers both aims
  return { idle, run, shoot, jump, ...buildPlayerAimTorsoFrames() };
}

// ---------- muzzle flash ----------

function flameStar(p: Pix, cx: number, cy: number, reach: number, inner: number, color: number, rot: number): void {
  const pts: [number, number][] = [];
  const spikes = 5;
  for (let k = 0; k < spikes * 2; k++) {
    const a = rot + (k * Math.PI) / spikes;
    const r = k % 2 === 0 ? reach : inner;
    pts.push([cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r]);
  }
  p.poly(pts, [color]);
}

export function buildPlayerFlashFrames(): Record<string, Pix[]> {
  const frames: Pix[] = [];
  const reaches = [9, 7.5, 6];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(FLASH_W, FLASH_H);
    const R = reaches[i];
    flameStar(p, 5, 8, R, R * 0.45, 0xff8a1a, 0.2 + i * 0.3);
    flameStar(p, 5, 8, R * 0.7, R * 0.3, 0xffd830, 0.5 + i * 0.2);
    p.ellipse(5, 8, 2.6 - i * 0.4, 2.6 - i * 0.4, [0xffffff], { dither: false });
    frames.push(p);
  }
  return { flash: frames };
}

/** Aim-up muzzle flash: flames point up, the bottom centre of the frame is the muzzle. */
export function buildPlayerFlashUpFrames(): Record<string, Pix[]> {
  const frames: Pix[] = [];
  const reaches = [7, 6, 5];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(FLASH_UP_W, FLASH_UP_H);
    const R = reaches[i];
    flameStar(p, 8, 9, R, R * 0.45, 0xff8a1a, 0.2 + i * 0.3);
    flameStar(p, 8, 9, R * 0.7, R * 0.3, 0xffd830, 0.5 + i * 0.2);
    p.ellipse(8, 9, 2.4 - i * 0.4, 2.4 - i * 0.4, [0xffffff], { dither: false });
    frames.push(p);
  }
  return { flashUp: frames };
}

// ---------- composites for the contact sheet ----------

const COMPOSITE_PAD = 16;
const COMPOSITE_W = FRAME_W + 32;

interface CompositeFlash { frame: Pix; x: number; y: number }

function composite(legs: Pix, torso: Pix, flash?: CompositeFlash): Pix {
  const out = new Pix(COMPOSITE_W, FRAME_H);
  out.blit(legs, COMPOSITE_PAD, 0);
  out.blit(torso, COMPOSITE_PAD, 0);
  if (flash) out.blit(flash.frame, flash.x, flash.y);
  return out;
}

/** Horizontal flash: left-centre anchored at the barrel tip, recoil shifts it back. */
function horizontalFlash(frame: Pix, kick: number): CompositeFlash {
  return { frame, x: COMPOSITE_PAD + MUZZLE_X + kick - 4, y: MUZZLE_Y - FLASH_H / 2 };
}

/** Aim-up flash: bottom centre anchored at the raised muzzle, recoil moves it down. */
function upFlash(frame: Pix, kickDown: number): CompositeFlash {
  return { frame, x: COMPOSITE_PAD + AIM_MUZZLE_X - FLASH_UP_W / 2, y: AIM_MUZZLE_Y + kickDown - FLASH_UP_H };
}

/** Full-body composites (96x56, body centred at x=48) for the contact sheet. */
export function buildPlayerFrames(): Record<string, Pix[]> {
  const legs = buildPlayerLegsFrames();
  const torso = buildPlayerTorsoFrames();
  const flash = buildPlayerFlashFrames().flash;
  const aim = buildPlayerAimTorsoFrames();
  const flashUp = buildPlayerFlashUpFrames().flashUp;
  return {
    idle: torso.idle.map((t) => composite(legs.idle[0], t)),
    run: torso.run.map((t, i) => composite(legs.run[i], t)),
    shoot: torso.shoot.map((t, i) => composite(legs.idle[0], t, horizontalFlash(flash[i], SHOOT_KICK[i]))),
    jump: [composite(legs.jumpUp[0], torso.jump[0]), composite(legs.fall[0], torso.jump[1])],
    aimIdle: aim.aimIdle.map((t) => composite(legs.idle[0], t)),
    aimRun: aim.aimRun.map((t, i) => composite(legs.run[i], t)),
    aimShoot: aim.aimShoot.map((t, i) => composite(legs.idle[0], t, upFlash(flashUp[i], AIM_SHOOT_KICK[i]))),
    aimJump: [composite(legs.jumpUp[0], aim.aimJump[0])],
  };
}

/** Head close-up of the idle pose, for a 16x hero inspection. */
export function buildPlayerHeroFrames(): Record<string, Pix[]> {
  const full = buildPlayerFrames().idle[0];
  const crop = new Pix(30, 26);
  crop.blit(full, -(COMPOSITE_PAD + 16), -8);
  return { hero: [crop] };
}
