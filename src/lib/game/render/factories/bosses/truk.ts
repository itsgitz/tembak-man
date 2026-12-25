// Truk: painted war truck. Cargo box with three painted panels, red cab, dual wheels.
// Layer painters for the truk boss. Each function returns one layer for tank-space (see tank-space.ts).

import { Pix, RAMPS } from '../../pixel/pix.js';
import type { BossSkin } from './skin.js';
import {
  BOSS_FW, BOSS_FH, ell, cap, lin, box, poly, rivet, dot, hole, breach, flame, puffs, X, Y,
} from './tank-space.js';

// ---- design C: painted war truck (art-truck style fortress) ------------------
const OL = 0x120c14;
const RIVET_HI = 0xd8e0ea;
const RIVET_LO = 0x222a36;
const TURQ: readonly number[] = [0x0a3a40, 0x12686a, 0x1ea0a0, 0x4ad0c8, 0xa0f0e4];
const RED_P: readonly number[] = [0x3a0a10, 0x7a1a1a, 0xb83a2a, 0xe0603a, 0xf8a070];
const YEL_P: readonly number[] = [0x4a3008, 0x8a6010, 0xc8901c, 0xf0c040, 0xfff0a0];
const TYRE: readonly number[] = [OL, 0x161a22, 0x22262e, 0x343a46];
const LAMP: readonly number[] = [OL, 0x7a4a10, 0xe08a18, 0xfff0a0];
const SCORCH: readonly number[] = [OL, 0x120c14, 0x1a1020, 0x2e2436];
const DENT: readonly number[] = [OL, 0x180a26, 0x281240];
const GLASS: readonly number[] = [OL, 0x9a4a10, 0xe08a18, 0xffc040, 0xfff4c0];

export function rim(p: Pix, x: number, y: number, w: number, h: number): void {
  lin(p, x, y, x + w, y, OL);
  lin(p, x, y + h, x + w, y + h, OL);
  lin(p, x, y, x, y + h, OL);
  lin(p, x + w, y, x + w, y + h, OL);
}

export function hullBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // chassis rail under the body
  box(p, -50, 12, 106, 5, RAMPS.gunmetal);
  box(p, 13, 24, 10, 12, RAMPS.gunmetal); // gap filler: turret ring sits on this, no hole
  // cargo box: wooden lower half with plank lines and steel corner posts
  box(p, -50, 17, 64, 25, RAMPS.wood);
  for (const y of [22, 28, 34, 39]) lin(p, -50, y, 14, y, OL);
  for (const x of [-50, -10, 14]) box(p, x, 17, 3, 58, RAMPS.steel);
  // upper painted band and steel roof rail
  box(p, -47, 42, 58, 28, RAMPS.steel); // frame behind the panels
  box(p, -50, 70, 64, 6, RAMPS.steel);
  lin(p, -50, 70, 14, 70, OL);

  // three painted panels: sunset, mountain, waves (no lettering)
  // sunset: red horizon, yellow sky, sun
  box(p, -46, 44, 18, 24, YEL_P);
  box(p, -46, 44, 18, 9, RED_P);
  ell(p, -37, 54, 4, 4, [YEL_P[2], YEL_P[3], YEL_P[4]]);
  rim(p, -46, 44, 18, 24);
  // mountain: turquoise sky, red peaks
  box(p, -26, 44, 18, 24, TURQ);
  poly(p, [[-26, 44], [-19, 60], [-13, 49], [-9, 55], [-8, 44]], RED_P);
  rim(p, -26, 44, 18, 24);
  // waves: yellow field, turquoise wave lines
  box(p, -6, 44, 18, 24, YEL_P);
  for (const y of [48, 55, 62]) {
    for (let x = -6; x < 10; x += 4) {
      lin(p, x, y, x + 2, y + 2, TURQ[3]);
      lin(p, x + 2, y + 2, x + 4, y, TURQ[3]);
    }
  }
  rim(p, -6, 44, 18, 24);
  // rivets on the frame
  for (const x of [-44, -28, -12, 8]) rivet(p, x, 66, RIVET_HI, RIVET_LO);

  // marker lights along the roof rail
  for (let x = -46; x <= 10; x += 6) ell(p, x, 73, 1.2, 1.2, LAMP);

  // cab: tall, red, yellow stripe, bonnet with a grille at the front
  poly(p, [[22, 16], [22, 72], [46, 72], [54, 62], [58, 46], [58, 20], [56, 16]], RED_P);
  lin(p, 22, 38, 56, 38, YEL_P[3]); // yellow stripe
  lin(p, 22, 37, 56, 37, YEL_P[2]);
  box(p, 52, 19, 4, 16, [OL]); // grille
  for (const y of [21, 25, 29, 33]) lin(p, 52, y, 56, y, RAMPS.gunmetal[3]);
  lin(p, 30, 17, 30, 40, OL); // door seam
  // window frame, the glass itself sits in the eyes layer
  box(p, 35, 43, 19, 25, RAMPS.gunmetal);
  for (const [x, y] of [[36, 67], [50, 67]]) rivet(p, x, y, RIVET_HI, RIVET_LO);
  // bumper with marker lights
  box(p, 54, 12, 6, 8, RAMPS.steel);
  for (const y of [14, 17]) ell(p, 58.5, y, 0.9, 0.9, LAMP);

  if (dmg >= 2) {
    ell(p, -40, 60, 5, 3, SCORCH); // scorched sunset panel
    ell(p, -20, 56, 4, 3, DENT);
    ell(p, 4, 52, 3, 2, DENT);
    hole(p, -34, 30, 3, 2.5); // dented, torn plank
  }
  if (dmg >= 3) {
    breach(p, -42, 36, 4, 3); // torn box wall, glowing inside
    breach(p, 4, 22, 3, 2.5);
    hole(p, 40, 22, 3, 2); // cab door holed
  }
  return p.outline();
}

// Three dual wheels. Each wheel spins: spokes move one step per frame.
const WHEELS: readonly number[] = [-38, -4, 40];

export function tracksFrame(f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const spin = (f * Math.PI) / 8;
  for (const wx of WHEELS) {
    // dual tyres: a second tyre peeks out behind the first
    ell(p, wx + 2.5, 8.5, 8, 8, TYRE);
    ell(p, wx, 8.5, 8.5, 8.5, TYRE);
    // rim: lit steel ring, dark inner disc
    ell(p, wx, 8.5, 6, 6, [OL, 0x30344e, 0x4c5470, 0x7a8294]);
    ell(p, wx, 8.5, 4.4, 4.4, RAMPS.steel);
    // spokes: four dark bars that turn with the wheel
    for (const a of [spin, spin + Math.PI / 2, spin + Math.PI, spin + (3 * Math.PI) / 2]) {
      lin(p, wx + Math.cos(a) * 1.8, 8.5 + Math.sin(a) * 1.8, wx + Math.cos(a) * 4, 8.5 + Math.sin(a) * 4, OL);
    }
    // hub: dark ring with a bright cap, and four bolts that turn with the spokes
    ell(p, wx, 8.5, 2.1, 2.1, [OL, 0x343a46, 0x7a8294]);
    ell(p, wx, 8.5, 1.1, 1.1, [0xe6ecf2]);
    for (let k = 0; k < 4; k++) {
      const a = spin + (k * Math.PI) / 2 + Math.PI / 4;
      dot(p, wx + Math.cos(a) * 3, 8.5 + Math.sin(a) * 3, 0xe6ecf2);
    }
  }
  // mud flaps hang behind the rear wheel and in front of the cab wheel
  poly(p, [[-52, 14], [-48, 14], [-48, 3], [-52, 3]], RAMPS.gunmetal);
  poly(p, [[44, 14], [48, 14], [48, 3], [44, 3]], RAMPS.gunmetal);
  return p.outline();
}

export function turretBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // turret ring on the front of the cargo box, at cannon height
  ell(p, 10, 35, 12, 5, [OL, RAMPS.steel[1], RAMPS.steel[2]]);
  // gun dome: steel with a red paint band and a turquoise trim ring
  ell(p, 10, 44, 9, 8, [OL, RAMPS.gunmetal[2], RAMPS.gunmetal[3], RAMPS.steel[4]]);
  lin(p, 2, 42, 18, 42, RED_P[3]);
  ell(p, 10, 44, 9, 1.2, TURQ);
  rivet(p, 4, 46, RIVET_HI, RIVET_LO);
  rivet(p, 16, 46, RIVET_HI, RIVET_LO);
  // hatch with a machine gun
  ell(p, 9, 52, 3, 2.5, RAMPS.gunmetal);
  cap(p, 12, 52, 24, 54, 1.4, 1.2, RAMPS.gunmetal);
  if (dmg >= 2) {
    ell(p, 4, 49, 4, 2.5, SCORCH);
    hole(p, 14, 40, 2, 1.5);
  }
  if (dmg >= 3) {
    breach(p, 8, 44, 3, 2.5);
    hole(p, 3, 52, 2.5, 2);
    poly(p, [[12, 50], [18, 54], [16, 48]], [OL]); // crumpled top plate
  }
  return p.outline();
}

export function cannonFrame(): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  box(p, 8, 32, 10, 8, RAMPS.gunmetal); // breech, in the turret
  cap(p, 16, 36, 54, 36, 3.2, 3, RAMPS.gunmetal); // barrel at cannon height
  lin(p, 18, 38, 52, 38, 0xb4bccb);
  cap(p, 14, 32, 22, 30, 1.5, 1.5, RAMPS.steel);
  box(p, 52, 31, 6, 10, RAMPS.steel); // muzzle brake
  lin(p, 54, 31, 54, 40, OL);
  cap(p, 56, 36, 59, 36, 2.8, 2.5, RAMPS.gunmetal);
  ell(p, 59.8, 36, 1.4, 2.4, [OL, OL]); // bore
  return p.outline();
}

export function eyeFrame(hot: boolean, f: number, broken: boolean): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // barred windscreen: two glowing halves with a centre post
  const glow = hot ? [0x9a4a10, 0xe08a18, 0xffc040, 0xfff4c0] : GLASS;
  const pulse = f % 2 === 0 ? 0 : 0.6;
  poly(p, [[36, 45], [43, 45], [43, 66], [36, 66]], glow);
  if (broken) {
    // right half shattered: dark glass with a crack
    poly(p, [[45, 45], [52, 45], [53, 66], [45, 66]], [OL, 0x1a1020, 0x2e2436]);
    lin(p, 46, 52, 50, 60, 0xc8d0e0);
  } else {
    poly(p, [[45, 45], [52, 45], [53, 66], [45, 66]], glow);
  }
  if (hot) lin(p, 36, 46 + pulse, 43, 46 + pulse, 0xffffff);
  for (const x of [38, 41]) lin(p, x, 46, x, 65, OL);
  for (const x of [47, 50]) lin(p, x, 46, x, 65, OL);
  lin(p, 36, 56, 52, 56, OL); // transom bar
  lin(p, 36, 60, 52, 60, OL);
  return p;
}


/** Fire and smoke for damage phases 2 and 3. */
export function fxFrame(kind: 2 | 3, f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const k = [1, 0.8, 1.2, 0.9][f % 4];
  const sway = f % 2 === 0 ? -0.8 : 0.8;
  if (kind === 2) {
    flame(p, -22, 40, 3, 4 * k);
    flame(p, 2, 24, 2.5, 3.7 * k);
    flame(p, 12, 50, 2.5, 3 * k);
    return p.outline(OL);
  }
  flame(p, -42, 36, 4, 11 * k);
  flame(p, 3, 20, 3.5, 9 * k);
  flame(p, 10, 50, 3, 9 * k);
  flame(p, 33, 40, 3, 7 * k);
  puffs(p, -36 + sway, 74, f, 1);
  puffs(p, 4 - sway, 76, f, 2);
  puffs(p, 44 + sway, 76, f, 3);
  return p;
}


export const TRUK: BossSkin = {
  idleFrameMs: 110,
  hull: hullBase,
  tracks: tracksFrame,
  turret: turretBase,
  cannon: cannonFrame,
  eyes: eyeFrame,
  fx: fxFrame,
};
