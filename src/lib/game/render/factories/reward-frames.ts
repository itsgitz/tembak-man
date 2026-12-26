import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

// Reward items a freed prisoner drops (presentation only). Pure: no three.
// Both are 20 x 18 px with 4 glint frames. Grenades: a bundle of three olive grenades on an orange
// strap. Points: a gold star medal on a red ribbon. Same bob as the weapon crate.

export const REWARD_W = 20;
export const REWARD_H = 18;
export const REWARD_GLINT_FRAMES = 4;

const INK = 0x120c14;
const OLIVE: Ramp = RAMPS.olivePaint;
const STRAP: Ramp = [0x5a1e08, 0x9a3a10, 0xd0602a, 0xf08a40, 0xffc070];
const GOLD: Ramp = [0x6a4008, 0x9a6418, 0xc8901e, 0xf0c040, 0xfff0a0];
const RIBBON: Ramp = [0x4a0c14, 0x7a1a24, 0xb0303a, 0xd85050, 0xf09090];
const GLINT = 0xffffff;
const STAR: Ramp = [0xc8a030, 0xf8f0c8, 0xfffdf0, 0xffffff, 0xffffff];

/** Glint column on each frame. The glint crosses the grenades or the medal. */
const GLINT_X = [3, 8, 12, 16] as const;

function grenadeFrame(glint: number): Pix {
  const p = new Pix(REWARD_W, REWARD_H);
  // three olive grenades side by side, each with a small lever on top
  for (const cx of [5, 10, 15]) {
    p.ellipse(cx, 11, 3.2, 3.6, OLIVE);
    p.rect(cx - 1, 6, 2, 2, OLIVE[1]);
    p.px(cx, 5, GOLD[2]);
  }
  // orange strap across the bundle
  p.line(1, 9, 18, 14, STRAP[2]).line(1, 10, 18, 15, STRAP[1]);
  p.px(9, 12, STRAP[4]);
  // moving glint
  p.rect(glint, 7, 2, 2, GLINT);
  return p.outline(INK);
}

function pointsFrame(glint: number): Pix {
  const p = new Pix(REWARD_W, REWARD_H);
  // red ribbon tails behind the medal
  p.poly([[6, 1], [9, 1], [8, 7], [7, 7]], RIBBON);
  p.poly([[11, 1], [14, 1], [13, 7], [12, 7]], RIBBON);
  // gold disc with a darker rim
  p.ellipse(10, 10, 6.2, 6.2, GOLD);
  p.ellipse(10, 10, 4.6, 4.6, [GOLD[2], GOLD[3], GOLD[4], GOLD[4], GOLD[4]]);
  // a pale five-point star in the middle, so it reads against the gold
  p.poly([[10, 5.5], [11.4, 8.8], [14.8, 9], [12.1, 10.9], [13.1, 14.2], [10, 12.3], [6.9, 14.2], [7.9, 10.9], [5.2, 9], [8.6, 8.8]], STAR);
  // moving glint
  p.rect(glint, 4, 2, 3, GLINT);
  return p.outline(INK);
}

export function buildRewardFrames(kind: 'grenades' | 'points'): Record<'idle', Pix[]> {
  const make = kind === 'grenades' ? grenadeFrame : pointsFrame;
  return { idle: GLINT_X.map((x) => make(x)) };
}

/** Both reward kinds in one sheet (for the contact sheet tool): one row per kind. */
export function buildRewardSheet(): Record<'grenades' | 'points', Pix[]> {
  return { grenades: buildRewardFrames('grenades').idle, points: buildRewardFrames('points').idle };
}
