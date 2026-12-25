// Kumbang: armoured rhino beetle. Purple shell, bronze trim, three stepping legs, amber compound eyes.
// Layer painters for the kumbang boss. Each function returns one layer for tank-space (see tank-space.ts).

import { Pix, RAMPS } from '../../pixel/pix.js';
import type { BossSkin } from './skin.js';
import {
  BOSS_FW, BOSS_FH, ell, cap, lin, box, poly, rivet, dot, hole, breach, flame, puffs, surfaceAt, X, Y,
} from './tank-space.js';

// ---- design A: Rhino beetle (kumbang badak) -----------------------------------
const OL = 0x120c14;
const RIVET_HI = 0xf0c870;
const RIVET_LO = 0x3a2010;
const PURPLE: readonly number[] = [0x120a1c, 0x1e0e30, 0x34184e, 0x552a7e, 0x8a58ae];
const PURPLE_DK: readonly number[] = [0x0e0716, 0x180a26, 0x281240, 0x402260, 0x66428a];
const BRONZE: readonly number[] = [0x2c1a0c, 0x5a3a16, 0x8a5e26, 0xc08a3e, 0xf0c870];
// brighter amber than the first draft: hot core and a pale glint
const AMBER: readonly number[] = [0x4a2008, 0xa84e10, 0xffa820, 0xffd050, 0xfff8d8];
const SHELL_HI = 0xe0c0f8;
const SCORCH: readonly number[] = [OL, 0x120c14, 0x1a1020, 0x2e2436];
const DENT: readonly number[] = [OL, 0x180a26, 0x281240];
const MOUTH: readonly number[] = [OL, 0x3a0a18, 0x6a1a24, 0x9a2a30];

export function hullBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // abdomen: dark purple capsule, lower body
  cap(p, -40, 27, 26, 27, 8, 10, PURPLE_DK);
  // head: wedge with a hard brow line and a jaw at the front
  poly(p, [[18, 22], [42, 42], [56, 40], [58, 34], [50, 26], [18, 16]], PURPLE);
  // mouth cavity; the cannon barrel is drawn across it
  poly(p, [[46, 30], [57, 32], [57, 39], [46, 37]], MOUTH);
  lin(p, 46, 30, 57, 32, BRONZE[3]); // lower lip
  // underbelly segment lines and bronze trim
  for (const x of [-30, -14, 2, 18]) lin(p, x, 19, x, 28, OL);
  lin(p, -40, 17, 24, 17, BRONZE[2]);
  // leg sockets
  for (const x of [-34, -2, 26]) ell(p, x, 22, 4, 2.5, BRONZE);
  rivet(p, 28, 28, RIVET_HI, RIVET_LO);
  rivet(p, 34, 26, RIVET_HI, RIVET_LO);
  lin(p, 30, 30, 40, 32, OL); // head plate seam

  if (dmg >= 2) {
    ell(p, -20, 21, 4, 2, DENT); // dent in the underbelly
    ell(p, 12, 25, 3, 1.6, DENT);
    ell(p, -30, 30, 5, 2.5, SCORCH);
    hole(p, 36, 40, 2.5, 1.5); // chipped brow plate
  }
  if (dmg >= 3) {
    breach(p, -10, 23, 3.5, 2.5);
    breach(p, 6, 22, 2.5, 2);
    hole(p, 22, 27, 2, 1.8);
  }
  return p.outline();
}

// Three armoured legs, one per side pair. Each leg steps with its own phase: a tripod-like gait.
const LEG_X: readonly number[] = [-36, -2, 28];
const LEG_OFF: readonly number[] = [0, 2, 1];
const STEP_DX: readonly number[] = [2, 0, -2, -1];
const STEP_LIFT: readonly number[] = [0, 0, 2, 1];

export function tracksFrame(f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  LEG_X.forEach((hx, i) => {
    const s = (f + LEG_OFF[i]) % 4;
    const fx = hx + 7 + STEP_DX[s];
    const lift = STEP_LIFT[s];
    cap(p, hx, 24, hx + 4, 12, 3.2, 2.6, PURPLE); // thigh
    ell(p, hx + 4, 12, 2.2, 2.2, BRONZE); // knee joint
    cap(p, hx + 4, 12, fx, 4 + lift, 2.4, 1.8, PURPLE); // shin
    ell(p, fx + 1, 2 + lift, 3.2, 1.8, BRONZE); // foot pad
  });
  return p.outline();
}

export function turretBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // bronze collar where the shell meets the hull
  ell(p, -4, 38, 34, 6, [OL, BRONZE[1], BRONZE[2], BRONZE[3]]);
  // split shell: left half and right half, each with its own shade
  poly(p, [[-42, 40], [-40, 50], [-32, 60], [-18, 66], [-2, 68], [-2, 38]], PURPLE);
  poly(p, [[-2, 68], [14, 67], [26, 60], [32, 48], [32, 38], [-2, 38]], PURPLE_DK);
  // split line: a dark groove two px wide with a lit lip on the right wing case
  lin(p, -2, 38, -2, 68, OL);
  lin(p, -3, 39, -3, 67, OL);
  lin(p, -1, 40, -1, 67, SHELL_HI);
  // small open wing edge: the right wing case lifts off the shell at the top
  poly(p, [[-2, 68], [-5, 74], [1, 72], [3, 68]], PURPLE);
  lin(p, -5, 74, 1, 72, BRONZE[3]);
  // bronze rim along the shell top
  lin(p, -40, 50, -32, 60, BRONZE[3]);
  lin(p, -32, 60, -18, 66, BRONZE[3]);
  lin(p, -18, 66, -2, 68, BRONZE[3]);
  lin(p, -2, 68, 14, 67, BRONZE[3]);
  lin(p, 14, 67, 26, 60, BRONZE[3]);
  // glossy highlight, one stroke per half
  lin(p, -34, 54, -24, 62, SHELL_HI);
  lin(p, -20, 64, -8, 67, SHELL_HI);
  lin(p, 2, 64, 12, 63, SHELL_HI);
  // raised bronze tubercles along the wing-case ridge
  for (const [x, y] of [[-30, 60], [-16, 66], [-2, 68]]) ell(p, x, y, 2.2, 1.8, BRONZE);
  // rivets on the collar
  for (const [x, y] of [[-28, 42], [-14, 40], [6, 40], [22, 44]]) rivet(p, x, y, RIVET_HI, RIVET_LO);

  // horn: big, bronze, curves up over the cannon
  poly(p, [[22, 54], [34, 54], [46, 62], [54, 72], [60, 80], [55, 81], [48, 75], [40, 67], [30, 60], [22, 58]], BRONZE);
  lin(p, 34, 57, 46, 66, BRONZE[4]);

  if (dmg >= 2) {
    ell(p, -14, 60, 6, 3, SCORCH); // scorch on the shell crown
    ell(p, 10, 58, 4, 2, DENT); // dent
    hole(p, -34, 56, 4, 3); // torn-off rear plate
  }
  if (dmg >= 3) {
    breach(p, -10, 57, 4, 3); // cracked shell with glowing core
    breach(p, -24, 52, 3, 2.5);
    hole(p, 20, 64, 3, 2);
    // horn tip snapped off: jagged stub
    poly(p, [[22, 54], [34, 54], [42, 58], [46, 64], [40, 62], [36, 66], [30, 60], [22, 58]], BRONZE);
    lin(p, 38, 62, 44, 68, OL);
  }
  return p.outline();
}

export function cannonFrame(): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  box(p, 10, 31, 14, 10, PURPLE); // breech, inside the shell mouth
  cap(p, 20, 36, 56, 36, 3.4, 3, RAMPS.gunmetal); // barrel
  lin(p, 22, 38, 54, 38, 0xb4bccb);
  cap(p, 16, 32, 26, 30, 1.5, 1.5, BRONZE); // recoil cylinder
  box(p, 52, 31, 5, 10, BRONZE); // collar
  lin(p, 52, 31, 52, 40, OL);
  cap(p, 56, 36, 59, 36, 2.8, 2.5, RAMPS.gunmetal); // muzzle tip
  ell(p, 59.8, 36, 1.4, 2.4, [OL, OL]); // bore
  return p.outline();
}

export function eyeFrame(hot: boolean, f: number, broken: boolean): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const r = hot ? 2.7 : 2.4 + (f % 2) * 0.2;
  // two amber compound eyes on the brow; with broken, the right eye is a cracked socket
  const eyes: [number, number][] = broken ? [[36, 38]] : [[36, 38], [46, 41]];
  for (const [x, y] of eyes) {
    if (hot) ell(p, x, y, r + 1.6, r + 1.6, RAMPS.fire);
    ell(p, x, y, r + 0.7, r + 0.7, [OL, 0x3a1a06, 0x8a3e0c, 0x8a3e0c]);
    ell(p, x, y, r, r, hot ? [0xe08a18, 0xffc040, 0xfff4c0, 0xffffff] : AMBER);
    dot(p, x - 0.7, y + 0.7, 0xffffff);
  }
  if (broken) {
    ell(p, 46, 41, 2.8, 2.8, [OL, 0x1a1020, 0x2e2436]);
    lin(p, 43, 39, 49, 43, 0xc8d0e0);
  }
  return p;
}


/** Fire and smoke for damage phases 2 and 3. */
export function fxFrame(kind: 2 | 3, f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const hull = hullBase(kind);
  const k = [1, 0.8, 1.2, 0.9][f % 4];
  const sway = f % 2 === 0 ? -0.8 : 0.8;
  if (kind === 2) {
    flame(p, -30, surfaceAt(hull, -30), 3, 4 * k);
    flame(p, 36, surfaceAt(hull, 36), 2.5, 3.7 * k);
    flame(p, -14, surfaceAt(hull, -14), 2.5, 3 * k);
    return p.outline(OL);
  }
  flame(p, -30, surfaceAt(hull, -30), 4, 11 * k);
  flame(p, -12, surfaceAt(hull, -12), 4, 10 * k);
  flame(p, 40, surfaceAt(hull, 40), 3, 9 * k);
  flame(p, 22, surfaceAt(hull, 22), 3, 7 * k);
  puffs(p, -22 + sway, 72, f, 1);
  puffs(p, -40 - sway, 54, f, 2);
  puffs(p, 36 + sway, 70, f, 3);
  return p;
}


export const KUMBANG: BossSkin = {
  idleFrameMs: 200,
  hull: hullBase,
  tracks: tracksFrame,
  turret: turretBase,
  cannon: cannonFrame,
  eyes: eyeFrame,
  fx: fxFrame,
};
