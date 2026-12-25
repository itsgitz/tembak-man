// Hero skin contract. A skin holds one look (ramps, face, shirt, lower legs). The rig in
// ../player-frames.ts owns the shared shapes: IK legs, poses, bob, recoil, guns and flashes.
// Pure pixel code: no three, no DOM.

import type { Pix, Ramp } from '../../pixel/pix.js';

export type { Ramp };

export const OUT = 0x120c14;

export interface TorsoPose {
  bob: number;
  kick: number;
  flutter: number;
}

export interface HeroHead {
  /** Top-left of the face bitmap, in frame px. */
  x: number;
  y: number;
  rows: readonly string[];
  palette: Record<string, number>;
  /** Row whose eyes move up one row for the aim-up head (the brow row). */
  lookUpBrow: number;
}

export interface HeroArm {
  /** Near sleeve (gun arm). */
  sleeve: Ramp;
  /** Near forearm and hand. */
  forearm: Ramp;
  /** Far arm, upper part. */
  farArm: Ramp;
  /** Far hand, at the foregrip. */
  farHand: Ramp;
}

export interface HeroSkin {
  /** Thigh and pelvis ramps (near leg, far leg). */
  trouser: Ramp;
  trouserFar: Ramp;
  /** Shin, knee and foot, below the rig's thigh. far = back leg. Knee at (kx,ky), ankle at (ax,ay). */
  drawLowerLeg(p: Pix, kx: number, ky: number, ax: number, ay: number, far: boolean): void;
  head: HeroHead;
  /** Extras around the face (hat, knot, hair band). Calls faceBitmap for the face. */
  drawHead(p: Pix, flutter: number, lookUp: boolean): void;
  /** Torso, shirt and far arm. Not the head. */
  drawBody(p: Pix, pose: TorsoPose, aim: boolean): void;
  arm: HeroArm;
  /** Gun stock and foregrip. */
  stock: Ramp;
}

/** Torso outline shared by all heroes: rounded shoulders, 15px wide, tapering to a 12px waist at y=40. */
export const BODY_SHAPE: [number, number][] = [[24, 28], [38, 28], [39, 31], [38, 36], [37, 40], [25, 40], [24, 36], [23, 31]];

/** Aim-up face: the brow row is dropped and repeated, so the eyes move one row up. */
export function lookUpRows(rows: readonly string[], brow: number): string[] {
  const r: string[] = [...rows];
  r.splice(brow - 1, 1);
  r.splice(brow + 2, 0, r[brow + 2]);
  return r;
}

const upCache = new WeakMap<readonly string[], string[]>();

/** Draws the face bitmap for the idle or aim-up head. */
export function faceBitmap(p: Pix, head: HeroHead, lookUp: boolean): void {
  let rows: readonly string[] = head.rows;
  if (lookUp) {
    let up = upCache.get(head.rows);
    if (!up) {
      up = lookUpRows(head.rows, head.lookUpBrow);
      upCache.set(head.rows, up);
    }
    rows = up;
  }
  p.bitmap(head.x, head.y, [...rows], head.palette);
}

/** Far arm: behind the body. Horizontal: reaches forward to the grip. Aim-up: raised behind the head. */
export function drawFarArm(p: Pix, aim: boolean, arm: HeroArm): void {
  if (aim) {
    p.capsule(26, 31, 28, 25, 2.4, 2.1, arm.farArm);
  } else {
    p.capsule(26, 31, 32, 38, 2.4, 2.1, arm.farArm);
    p.capsule(32, 38, 39, 41, 2.1, 1.9, arm.farHand);
  }
}
