// Pure pixel frames for the player rig. No three.js, no DOM (scripts/sprite-sheet.ts can load it).
// One rig draws every hero: the look (ramps, face, shirt, lower legs) comes from a HeroSkin in ./heroes/.
// Frame: 64x56, feet at the bottom centre (x=32, y=56), facing right. Gun barrel centreline at y=41
// (15px above the feet), muzzle tip at x=52 (20px right of centre).
// Layers: LEGS (own sprite), TORSO (own sprite, includes head, arms, gun), FLASH (22x16, own sheet).
// Builders that draw a hero take `hero: HeroId = DEFAULT_HERO`.

import { Pix, RAMPS } from '../pixel/pix.js';
import type { WeaponId } from '../../weapons.js';
import { DEFAULT_HERO, type HeroId } from '../../heroes.js';
import { HERO_SKINS } from './heroes/index.js';
import { OUT, type HeroSkin, type TorsoPose } from './heroes/skin.js';
import { KNIFE_FRAMES, drawKnifeArm, drawKnifeSmear } from './player-knife.js';

export const FRAME_W = 64;
export const FRAME_H = 56;
export const FLASH_W = 22;
export const FLASH_H = 16;
/** Aim-up flash sheet: 16x16 frames, bottom centre sits on the raised muzzle. */
export const FLASH_UP_W = 16;
export const FLASH_UP_H = 16;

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

function drawLeg(p: Pix, skin: HeroSkin, hx: number, hy: number, ax: number, ay: number, far: boolean): void {
  const [kx, ky] = ik(hx, hy, ax, ay);
  p.capsule(hx, hy, kx, ky, 3.4, 2.9, far ? skin.trouserFar : skin.trouser);
  skin.drawLowerLeg(p, kx, ky, ax, ay, far);
}

interface LegPose {
  nx: number; ny: number;
  fx: number; fy: number;
  bob: number;
}

const HIP_Y = 42;
const GROUND_Y = 51;

function drawLegs(skin: HeroSkin, pose: LegPose): Pix {
  const p = new Pix(FRAME_W, FRAME_H);
  const hy = HIP_Y - pose.bob;
  // pelvis block under the belt, then the two legs
  p.poly([[24, 41 - pose.bob], [38, 41 - pose.bob], [37, 45 - pose.bob], [25, 45 - pose.bob]], skin.trouser);
  drawLeg(p, skin, 29, hy, pose.fx, pose.fy, true);
  drawLeg(p, skin, 33, hy, pose.nx, pose.ny, false);
  return p.outline();
}

/** Run-cycle ankle for one leg at phase phi in [0,1). Stance slides back, swing lifts and kicks back. */
function runAnkle(phiIn: number, hipX: number): [number, number] {
  const phi = phiIn - Math.floor(phiIn); // wrap to [0,1)
  const x = hipX + 8 * Math.cos(2 * Math.PI * phi);
  const lift = phi < 0.5 ? 0 : 9 * Math.sin(2 * Math.PI * (phi - 0.5));
  return [x, GROUND_Y - lift];
}

export function buildPlayerLegsFrames(hero: HeroId = DEFAULT_HERO): Record<string, Pix[]> {
  const skin = HERO_SKINS[hero];
  const idle = drawLegs(skin, { nx: 33, ny: GROUND_Y, fx: 29, fy: GROUND_Y, bob: 0 });
  const run: Pix[] = [];
  for (let i = 0; i < 8; i++) {
    const phi = i / 8;
    const [nx, ny] = runAnkle(phi, 33);
    const [fx, fy] = runAnkle(phi + 0.5, 29);
    run.push(drawLegs(skin, { nx, ny, fx, fy, bob: RUN_BOB[i] }));
  }
  const jumpUp = drawLegs(skin, { nx: 38, ny: 45, fx: 30, fy: 46, bob: 0 });
  const fall = drawLegs(skin, { nx: 40, ny: GROUND_Y, fx: 21, fy: GROUND_Y, bob: 0 });
  return { idle: [idle], run, jumpUp: [jumpUp], fall: [fall] };
}

// ---------- torso (head, body, arms, gun) ----------

function drawBody(p: Pix, skin: HeroSkin, pose: TorsoPose, aim = false): void {
  skin.drawBody(p, pose, aim);
  skin.drawHead(p, pose.flutter, aim);
}

/** Horizontal gun: near arm down to the grip, stock, receiver, barrel with the muzzle at MUZZLE_X. */
function drawGunAssembly(p: Pix, skin: HeroSkin): void {
  const { sleeve, forearm } = skin.arm;
  p.capsule(38, 31, 40, 36, 3.6, 3.2, sleeve);
  p.capsule(40, 36, 40, 44, 2.6, 2.2, sleeve);
  p.capsule(40, 36, 40, 44, 2.1, 1.9, forearm);
  // stock, receiver (8px tall), barrel
  p.poly([[29, 37], [34, 36], [34, 45], [29, 44]], skin.stock);
  p.box(34, 37, 12, 8, RAMPS.gunmetal);
  p.rect(46, 40, 7, 1, RAMPS.gunmetal[4]);
  p.rect(46, 41, 7, 1, RAMPS.gunmetal[2]);
  p.rect(45, 40, 1, 2, RAMPS.fire[3]); // orange ring at barrel root
  p.px(MUZZLE_X, 40, OUT);
  p.px(MUZZLE_X, 41, OUT);
  // magazine and foregrip
  p.box(38, 45, 3, 6, RAMPS.gunmetal);
  p.box(45, 43, 3, 4, skin.stock);
  // glove on the grip
  p.ellipse(39.5, 45.5, 2.2, 2.2, RAMPS.leather, { dither: false });
  p.px(40, 44, 0x4a2a22);
}

/** Aim-up gun: arm raised with the elbow out, barrel straight up from the receiver. */
function drawGunAimAssembly(p: Pix, skin: HeroSkin): void {
  const { sleeve, forearm } = skin.arm;
  p.capsule(38, 31, 44, 37, 3.4, 3.0, sleeve);
  p.capsule(44, 37, 44, 33, 2.4, 2.2, sleeve);
  p.capsule(44, 37, 44, 33, 1.8, 1.6, forearm);
  // receiver (6 wide, 8 tall) and barrel (3 wide) pointing up
  p.box(41, 24, 6, 8, RAMPS.gunmetal);
  p.box(43, AIM_MUZZLE_Y, 3, 4, RAMPS.gunmetal);
  p.rect(43, AIM_MUZZLE_Y, 1, 4, RAMPS.gunmetal[4]); // lit left edge of the barrel
  p.rect(46, 24, 1, 8, RAMPS.gunmetal[1]); // shaded right edge of the receiver
  p.px(AIM_MUZZLE_X, AIM_MUZZLE_Y, OUT); // muzzle tip
  p.px(43, 23, RAMPS.fire[3]); // orange ring at the barrel root
  // stock behind the receiver, glove on the grip
  p.box(39, 27, 2, 5, skin.stock);
  p.ellipse(44.5, 33, 2.2, 2.0, RAMPS.leather, { dither: false });
}

function drawTorso(skin: HeroSkin, pose: TorsoPose): Pix {
  const body = new Pix(FRAME_W, FRAME_H);
  drawBody(body, skin, pose);
  const gun = new Pix(FRAME_W, FRAME_H);
  drawGunAssembly(gun, skin);
  // body moves with bob; gun assembly moves with bob and recoil
  const out = new Pix(FRAME_W, FRAME_H);
  out.blit(body, 0, -pose.bob);
  out.blit(gun, pose.kick, -pose.bob);
  return out.outline();
}

function drawTorsoAim(skin: HeroSkin, pose: TorsoPose): Pix {
  const body = new Pix(FRAME_W, FRAME_H);
  drawBody(body, skin, { bob: 0, kick: 0, flutter: pose.flutter }, true);
  const gun = new Pix(FRAME_W, FRAME_H);
  drawGunAimAssembly(gun, skin);
  const out = new Pix(FRAME_W, FRAME_H);
  out.blit(body, 0, -pose.bob);
  // the gun recoils down: kick is in px, positive moves it down
  out.blit(gun, 0, -pose.bob + pose.kick);
  return out.outline();
}

/** Aim-up torso frames: same bob and flutter cycles as the horizontal anims, gun pointing up. */
export function buildPlayerAimTorsoFrames(hero: HeroId = DEFAULT_HERO): Record<string, Pix[]> {
  const skin = HERO_SKINS[hero];
  const idle: Pix[] = [
    drawTorsoAim(skin, { bob: 0, kick: 0, flutter: 0 }),
    drawTorsoAim(skin, { bob: 0, kick: 0, flutter: 1 }),
    drawTorsoAim(skin, { bob: 1, kick: 0, flutter: 2 }),
    drawTorsoAim(skin, { bob: 1, kick: 0, flutter: 1 }),
  ];
  const run: Pix[] = [];
  const flutterRun = [0, 1, 2, 1, 0, 1, 2, 1];
  for (let i = 0; i < 8; i++) run.push(drawTorsoAim(skin, { bob: RUN_BOB[i], kick: 0, flutter: flutterRun[i] }));
  const shoot = AIM_SHOOT_KICK.map((kick, i) => drawTorsoAim(skin, { bob: 0, kick, flutter: 2 - i }));
  const jump = [drawTorsoAim(skin, { bob: 0, kick: 0, flutter: 2 })];
  return { aimIdle: idle, aimRun: run, aimShoot: shoot, aimJump: jump };
}

/**
 * Knife swing torso: body and head, then the near arm and blade, outlined together. The slash smear is
 * drawn after the outline so it has no dark rim.
 */
function drawTorsoKnife(skin: HeroSkin, frame: number): Pix {
  const body = new Pix(FRAME_W, FRAME_H);
  drawBody(body, skin, { bob: 0, kick: 0, flutter: 1 });
  const arm = new Pix(FRAME_W, FRAME_H);
  drawKnifeArm(arm, skin, frame);
  const out = new Pix(FRAME_W, FRAME_H);
  out.blit(body, 0, 0);
  out.blit(arm, 0, 0);
  out.outline();
  drawKnifeSmear(out, frame);
  return out;
}

export function buildPlayerTorsoFrames(hero: HeroId = DEFAULT_HERO): Record<string, Pix[]> {
  const skin = HERO_SKINS[hero];
  const idle: Pix[] = [
    drawTorso(skin, { bob: 0, kick: 0, flutter: 0 }),
    drawTorso(skin, { bob: 0, kick: 0, flutter: 1 }),
    drawTorso(skin, { bob: 1, kick: 0, flutter: 2 }),
    drawTorso(skin, { bob: 1, kick: 0, flutter: 1 }),
  ];
  const run: Pix[] = [];
  const flutterRun = [0, 1, 2, 1, 0, 1, 2, 1];
  for (let i = 0; i < 8; i++) run.push(drawTorso(skin, { bob: RUN_BOB[i], kick: 0, flutter: flutterRun[i] }));
  const shoot = SHOOT_KICK.map((kick, i) => drawTorso(skin, { bob: 0, kick, flutter: 2 - i }));
  const jump = [
    drawTorso(skin, { bob: 0, kick: 0, flutter: 2 }),
    drawTorso(skin, { bob: 0, kick: 0, flutter: 0 }),
  ];
  const knife: Pix[] = [];
  for (let i = 0; i < KNIFE_FRAMES; i++) knife.push(drawTorsoKnife(skin, i));
  // aim-up anims share this sheet (same 64x56 frame), so one torso sprite covers both aims
  return { idle, run, shoot, jump, knife, ...buildPlayerAimTorsoFrames(hero) };
}

// ---------- muzzle flash (shared by every hero) ----------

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

/** Ragged round front edge for the fan: tongues of flame, not a flat triangle. */
function inFan(along: number, across: number, reach: number): boolean {
  const tongue = Math.abs(across) % 3 === 0 ? 0 : 2;
  return Math.hypot(along, across) <= reach + 0.5 - tongue;
}

/** Shotgun fan, reaching right from the muzzle: a wide flame fan, orange edge and yellow core. */
function fanRight(p: Pix, ox: number, oy: number, reach: number, spread: number, color: number): void {
  for (let dx = 0; dx <= reach; dx++) {
    const half = Math.round(dx * spread);
    for (let dy = -half; dy <= half; dy++) if (inFan(dx, dy, reach)) p.px(ox + dx, oy + dy, color);
  }
}

/** Shotgun fan, reaching up from the raised muzzle. */
function fanUp(p: Pix, ox: number, oy: number, reach: number, spread: number, color: number): void {
  for (let dy = 0; dy <= reach; dy++) {
    const half = Math.round(dy * spread);
    for (let dx = -half; dx <= half; dx++) if (inFan(dy, dx, reach)) p.px(ox + dx, oy - dy, color);
  }
}

/** Shotgun muzzle flash: a wide fan that narrows over three frames. */
export function buildShotgunFlashFrames(): Record<string, Pix[]> {
  const frames: Pix[] = [];
  const reaches = [10, 8, 6];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(FLASH_W, FLASH_H);
    fanRight(p, 4, 8, reaches[i], 0.55, 0xff8a1a);
    fanRight(p, 4, 8, reaches[i] * 0.6, 0.35, 0xffd830);
    p.ellipse(4, 8, 2 - i * 0.3, 2 - i * 0.3, [0xffffff], { dither: false });
    frames.push(p);
  }
  return { flash: frames };
}

/** Shotgun aim-up flash: the fan points up from the bottom-centre muzzle. */
export function buildShotgunFlashUpFrames(): Record<string, Pix[]> {
  const frames: Pix[] = [];
  const reaches = [7, 6, 5];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(FLASH_UP_W, FLASH_UP_H);
    fanUp(p, 8, 9, reaches[i], 0.55, 0xff8a1a);
    fanUp(p, 8, 9, reaches[i] * 0.6, 0.35, 0xffd830);
    p.ellipse(8, 9, 2 - i * 0.3, 2 - i * 0.3, [0xffffff], { dither: false });
    frames.push(p);
  }
  return { flashUp: frames };
}

/** Rocket launch flash: a round orange-white burst at the muzzle, shrinking over three frames. */
export function buildRocketFlashFrames(): Record<string, Pix[]> {
  const frames: Pix[] = [];
  const radii = [5, 4, 3];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(FLASH_W, FLASH_H);
    const R = radii[i];
    p.ellipse(5, 8, R + 1.5, R + 1.5, [0xff8a1a], { dither: false });
    p.ellipse(5, 8, R, R, [0xffd830], { dither: false });
    p.ellipse(5, 8, R * 0.5, R * 0.5, [0xffffff], { dither: false });
    frames.push(p);
  }
  return { flash: frames };
}

/** Rocket aim-up flash: the same round burst, centred on the raised muzzle. */
export function buildRocketFlashUpFrames(): Record<string, Pix[]> {
  const frames: Pix[] = [];
  const radii = [5, 4, 3];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(FLASH_UP_W, FLASH_UP_H);
    const R = radii[i];
    p.ellipse(8, 9, R + 1.5, R + 1.5, [0xff8a1a], { dither: false });
    p.ellipse(8, 9, R, R, [0xffd830], { dither: false });
    p.ellipse(8, 9, R * 0.5, R * 0.5, [0xffffff], { dither: false });
    frames.push(p);
  }
  return { flashUp: frames };
}

/**
 * Muzzle flash builders per weapon. Pistol and machine gun share the first flash. Each builder returns
 * the anim name the sprite uses ('flash' or 'flashUp').
 */
export const FLASH_LOOK: Record<WeaponId, { horizontal: () => Record<string, Pix[]>; up: () => Record<string, Pix[]> }> = {
  pistol: { horizontal: buildPlayerFlashFrames, up: buildPlayerFlashUpFrames },
  machinegun: { horizontal: buildPlayerFlashFrames, up: buildPlayerFlashUpFrames },
  shotgun: { horizontal: buildShotgunFlashFrames, up: buildShotgunFlashUpFrames },
  rocket: { horizontal: buildRocketFlashFrames, up: buildRocketFlashUpFrames },
};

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
export function buildPlayerFrames(hero: HeroId = DEFAULT_HERO): Record<string, Pix[]> {
  const legs = buildPlayerLegsFrames(hero);
  const torso = buildPlayerTorsoFrames(hero);
  const flash = buildPlayerFlashFrames().flash;
  const aim = buildPlayerAimTorsoFrames(hero);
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
    knife: torso.knife.map((t) => composite(legs.idle[0], t)),
  };
}

/** Head close-up of the idle pose, for a 16x hero inspection. */
export function buildPlayerHeroFrames(hero: HeroId = DEFAULT_HERO): Record<string, Pix[]> {
  const full = buildPlayerFrames(hero).idle[0];
  const crop = new Pix(30, 26);
  crop.blit(full, -(COMPOSITE_PAD + 16), -8);
  return { hero: [crop] };
}
