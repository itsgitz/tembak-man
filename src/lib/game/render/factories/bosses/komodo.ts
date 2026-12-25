// Komodo: long low steel lizard. Sand back, slate belly, toothed belt and a snapping jaw.
// Layer painters for the komodo boss. Each function returns one layer for tank-space (see tank-space.ts).

import { Pix, RAMPS } from '../../pixel/pix.js';
import type { BossSkin } from './skin.js';
import {
  BOSS_FW, BOSS_FH, ell, cap, lin, box, poly, rivet, dot, hole, breach, flame, puffs, surfaceAt, X, Y,
} from './tank-space.js';

// ---- design B: Komodo (long low steel lizard) --------------------------------
const OL = 0x120c14;
const RIVET_HI = 0xc8ccd8;
const RIVET_LO = 0x20242e;
const SAND: readonly number[] = [0x3a3020, 0x6a5a3a, 0x9a8456, 0xc8ae70, 0xe8d8a0];
const SLATE: readonly number[] = [0x1a1e28, 0x2e3a4a, 0x4a5a6e, 0x6e7e8e, 0x98a4b0];
const SLATE_DK: readonly number[] = [0x0e1016, 0x161a22, 0x222a36, 0x34404e];
const RUST: readonly number[] = [0x3a0a0a, 0x6a1a16, 0x9a2a20, 0xc84a2a];
const EYE: readonly number[] = [0x1a2a08, 0x4a6a10, 0x9ac83a, 0xd8f040, 0xf8ffb0];
const SCORCH: readonly number[] = [OL, 0x120c14, 0x1a1020, 0x2e2436];
const DENT: readonly number[] = [OL, 0x161a22, 0x222a36];
const SCALE_DK = 0x3a3020;
const SCALE_HI = 0xf0e4b0;

/** Puts a pixel only where the sprite already has paint: scale marks stay inside the body. */
export function dotIn(p: Pix, x: number, y: number, c: number): void {
  const px = Math.floor(X(x));
  const py = Math.floor(Y(y));
  if (px < 0 || py < 0 || px >= p.w || py >= p.h) return;
  if (p.data[(py * p.w + px) * 4 + 3] === 0) return;
  p.px(px, py, c);
}
export function scales(p: Pix, x0: number, x1: number, y0: number, y1: number): void {
  let row = 0;
  for (let y = y0; y <= y1; y += 3, row++) {
    for (let x = x0 + (row % 2) * 2; x <= x1; x += 4) {
      dotIn(p, x, y, SCALE_DK);
      dotIn(p, x + 1, y + 1, SCALE_HI);
    }
  }
}

export function hullBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // segmented tail, rising at the rear
  // thick, tapering tail: radius 6 at the hip down to 3.4 at the tip
  const tail: [number, number, number][] = [[-40, 22, 6], [-48, 28, 5.8], [-53, 38, 5.2], [-55, 48, 4.2], [-54, 55, 3.4]];
  for (let i = 0; i < tail.length - 1; i++) {
    const [x0, y0, r0] = tail[i];
    const [x1, y1, r1] = tail[i + 1];
    cap(p, x0, y0, x1, y1, r0, r1, SAND);
  }
  for (const [x, y] of [[-48, 28], [-53, 38], [-55, 48]] as const) lin(p, x + 3, y - 3, x - 2, y + 2, OL); // segment joints
  // body: long and low, sand back, slate belly
  poly(p, [[-44, 24], [-30, 34], [-10, 38], [14, 38], [26, 32], [30, 22], [22, 14], [-30, 12], [-44, 16]], SAND);
  poly(p, [[-44, 16], [-30, 12], [22, 14], [30, 22], [26, 20], [-28, 16], [-44, 20]], SLATE);
  scales(p, -42, 24, 16, 34);
  // rust-red throat under the head
  poly(p, [[12, 36], [26, 31], [30, 22], [24, 15], [18, 20], [14, 28]], RUST);
  // neck socket where the head sits; dark and closed, so no hole shows when the head pops
  ell(p, 22, 38, 6, 6, SLATE_DK);
  rivet(p, -20, 20, RIVET_HI, RIVET_LO);
  rivet(p, 0, 20, RIVET_HI, RIVET_LO);
  rivet(p, 16, 22, RIVET_HI, RIVET_LO);
  lin(p, -30, 30, 14, 31, OL); // flank fold
  spineShapes(p, dmg);

  if (dmg >= 2) {
    ell(p, -18, 26, 6, 3, SCORCH);
    ell(p, 4, 30, 3, 2, DENT);
    hole(p, 8, 16, 2, 1.5);
  }
  if (dmg >= 3) {
    breach(p, -2, 28, 4, 3);
    breach(p, -30, 22, 2.5, 2);
    hole(p, -52, 54, 2, 2);
  }
  return p.outline();
}

/** Dorsal spines: tall at the head end, lower toward the tail. Tuples: x, height. */
const SPINES: readonly (readonly [number, number])[] = [[14, 10], [2, 9], [-10, 7], [-22, 5], [-32, 4]];

export function tracksFrame(f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const spin = (f * Math.PI) / 6;
  // belt: dark slate, rounded ends
  box(p, -44, 2, 84, 8, SLATE_DK);
  ell(p, -44, 6, 4, 4, SLATE_DK);
  ell(p, 40, 6, 4, 4, SLATE_DK);
  lin(p, -42, 9, 38, 9, SLATE[3]);
  // claw lugs on the belt top, sliding one step per frame
  for (let x = -44 + f * 2; x < 40; x += 8) {
    poly(p, [[x, 10], [x + 2, 14], [x + 4, 10]], RAMPS.bone);
  }
  // two toothed sprockets with claw teeth, rotating
  for (const sx of [-38, 34]) {
    ell(p, sx, 6, 6, 6, [OL, SLATE_DK[3], SLATE[2], SLATE[3]]);
    for (let k = 0; k < 6; k++) {
      const a = spin + (k * Math.PI) / 3;
      lin(p, sx + Math.cos(a) * 3, 6 + Math.sin(a) * 3, sx + Math.cos(a) * 7, 6 + Math.sin(a) * 7, RAMPS.bone[3]);
    }
    ell(p, sx, 6, 1.6, 1.6, HUB_C);
  }
  // clawed feet at both belt ends: four long claws each, the foot steps forward on odd frames
  const step = f % 2 === 1 ? 1.5 : 0;
  for (const ex of [-46, 40]) {
    for (let c = 0; c < 4; c++) {
      const cx = ex + c * 2.6 + step;
      poly(p, [[cx - 1.2, 5], [cx + 0.6, -1.5], [cx + 1.8, 5]], RAMPS.bone);
      lin(p, cx - 0.2, 4, cx + 0.4, 0, OL);
    }
  }
  return p.outline();
}
const HUB_C: readonly number[] = [OL, 0x222a36, 0x34404e];

/** Spines are part of the head-less back: they stay on the hull. */
export function spineShapes(p: Pix, dmg: number): void {
  SPINES.forEach(([x, h], i) => {
    if (dmg >= 2 && i === 2) return; // missing spine: a bare socket remains
    const top = dmg >= 3 && i <= 1 ? h * 0.5 : h; // two spines snapped in phase 3
    poly(p, [[x - 3, 32], [x, 34 + top], [x + 3, 32]], SLATE);
    lin(p, x, 34 + top, x + 1, 33, SLATE[4]);
  });
}

export function turretBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  // neck collar, dark steel
  ell(p, 26, 38, 7, 6, [OL, SLATE_DK[2], SLATE[1]]);
  // upper jaw: angular skull with a hard brow line
  poly(p, [[18, 40], [18, 50], [30, 54], [48, 52], [58, 46], [62, 42], [58, 40], [44, 42], [28, 41]], SAND);
  // lower jaw: below the mouth gap, where the tongue comes out
  poly(p, [[18, 38], [28, 33], [46, 32], [59, 33], [61, 36], [56, 35], [44, 33], [30, 34], [18, 37]], SAND);
  lin(p, 20, 48, 48, 50, SLATE_DK[1]); // brow
  scales(p, 22, 58, 36, 50);
  // flat steel teeth on both jaws, small and even
  for (let x = 34; x <= 56; x += 4) {
    poly(p, [[x, 40], [x + 2, 40], [x + 1, 37]], RAMPS.steel);
    poly(p, [[x + 2, 33], [x + 4, 33], [x + 3, 36]], RAMPS.steel);
  }
  // crest spines on top of the skull
  const crest = dmg >= 3 ? [[24, 52, 27, 56, 30, 52], [36, 53, 38, 56, 40, 53]] : [[24, 52, 27, 58, 30, 52], [34, 53, 37, 59, 40, 53], [44, 52, 46, 56, 48, 51]];
  for (const c of crest) poly(p, [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]]], RAMPS.bone);

  if (dmg >= 2) {
    ell(p, 40, 46, 6, 3, SCORCH);
    ell(p, 26, 44, 3, 2, DENT);
    hole(p, 52, 36, 2.5, 1.5); // chipped corner of the lower jaw
  }
  if (dmg >= 3) {
    breach(p, 36, 49, 3, 2);
    hole(p, 60, 37, 2, 1.6);
    poly(p, [[20, 46], [28, 40], [22, 40]], [OL]); // split along the jaw line
  }
  return p.outline();
}

export function cannonFrame(): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  box(p, 16, 32, 12, 8, SLATE); // breech, deep in the neck
  cap(p, 22, 36, 56, 36, 3, 2.8, RAMPS.gunmetal); // tongue
  lin(p, 24, 34, 54, 34, 0xb4bccb); // lit top
  lin(p, 24, 38, 54, 38, RUST[2]); // rust underside
  cap(p, 56, 36, 59.5, 38.5, 1.7, 1.2, RAMPS.gunmetal); // forked tip
  cap(p, 56, 36, 59.5, 33.5, 1.7, 1.2, RAMPS.gunmetal);
  ell(p, 59.3, 36, 1.1, 1.7, [OL, OL]); // bore between the prongs
  return p.outline();
}

export function eyeFrame(hot: boolean, f: number, broken: boolean): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const r = hot ? 2.0 : 1.8 + (f % 2) * 0.2;
  // with broken, the right eye is a dark socket with a crack
  const eyes: [number, number][] = broken ? [[30, 46]] : [[30, 46], [42, 47]];
  for (const [x, y] of eyes) {
    if (hot) ell(p, x, y, r + 1.4, r + 1.2, [0x2a4a10, 0x5a8a20, 0x9ac83a]);
    ell(p, x, y, r + 0.6, r + 0.6, [OL, 0x1a2a08, 0x4a6a10]);
    ell(p, x, y, r, r, hot ? [0x9ac83a, 0xd8f040, 0xf8ffb0, 0xffffff] : EYE);
    lin(p, x + 0.4, y + r * 0.9, x - 0.4, y - r * 0.9, OL); // vertical slit pupil
  }
  if (broken) {
    ell(p, 42, 47, 2.6, 2.6, [OL, 0x1a1020, 0x2e2436]);
    lin(p, 40, 45, 45, 49, 0xc8d0e0);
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
    flame(p, -6, surfaceAt(hull, -6), 3, 4 * k);
    flame(p, 6, surfaceAt(hull, 6), 2.5, 3.7 * k);
    flame(p, 27, surfaceAt(hull, 27), 2.5, 3 * k);
    return p.outline(OL);
  }
  flame(p, -16, surfaceAt(hull, -16), 4, 11 * k);
  flame(p, 4, surfaceAt(hull, 4), 3.5, 9 * k);
  flame(p, 26, surfaceAt(hull, 26), 3, 9 * k);
  flame(p, -52, surfaceAt(hull, -52), 2.5, 4 * k);
  puffs(p, -30 + sway, 50, f, 1);
  puffs(p, 46 - sway, 60, f, 2);
  puffs(p, -4 + sway, 60, f, 3);
  return p;
}


export const KOMODO: BossSkin = {
  idleFrameMs: 260,
  hull: hullBase,
  tracks: tracksFrame,
  turret: turretBase,
  cannon: cannonFrame,
  eyes: eyeFrame,
  fx: fxFrame,
};
