import { Pix } from '../pixel/pix.js';
import type { WeaponId } from '../../weapons.js';

// Ammo crate for the weapon pickup (presentation only). 26 x 22 px, drawn in side view.
// Wooden box with steel corner straps. Each weapon has its own band colour and its own contents on top,
// so the crates can be told apart from a distance. No letters.
//   machinegun: teal band with a bullet stencil; a brass ammo belt with bullet tips.
//   shotgun:    red band; red shells with brass caps stand in the box.
//   rocket:     yellow and black hazard band; two rocket noses stick out of the box.

export const CRATE_W = 26;
export const CRATE_H = 22;
const INK = 0x120c14;

/** The weapons that a crate can give (the pistol is never in a crate). */
export type CrateWeapon = Exclude<WeaponId, 'pistol'>;
export const CRATE_WEAPONS: readonly CrateWeapon[] = ['machinegun', 'shotgun', 'rocket'];

const WOOD = [0x2e1a24, 0x4e2e22, 0x7a4a2a, 0xa86e3a, 0xd09a58] as const;
const STEEL = [0x2a2c44, 0x4a5068, 0x7c8498, 0xb4bccb, 0xe6ecf2] as const;
const BRASS = [0x5a3a10, 0x8a5a20, 0xc08a30, 0xe0b050, 0xfff0a0] as const;
const TEAL = [0x0e3a3c, 0x1a5a5a, 0x2a8a80, 0x40b0a0, 0x7ae0d0] as const;
const RED = [0x3a0a0a, 0x6a1414, 0xa82424, 0xd8453a, 0xf07a60] as const;
const HAZARD = [0x5a4a00, 0x8a7410, 0xc8a820, 0xe8c83a, 0xfff080] as const;
const BLACK = 0x140f08;
const OLIVE = [0x3c4620, 0x6b7a34, 0x9aa84e] as const;
const ROCKET_RED = 0xc83a2a;
const ROCKET_RED_LIGHT = 0xe85a40;
const COPPER = 0xc8742e;
const COPPER_LIGHT = 0xe8905a;
const GLINT = 0xffffff;
/** Glint column (left pixel) on each idle frame. The glint crosses the top contents. */
const GLINT_X = [4, 9, 14, 19] as const;

/** Band colours and the stencil on top of each crate. */
const BAND: Record<CrateWeapon, readonly number[]> = { machinegun: TEAL, shotgun: RED, rocket: HAZARD };

function band(p: Pix, weapon: CrateWeapon): void {
  const c = BAND[weapon];
  p.rect(4, 13, 18, 3, c[2]);
  p.rect(4, 13, 18, 1, c[3]);
  p.rect(4, 15, 18, 1, c[1]);
  if (weapon === 'machinegun') {
    // bullet stencil
    p.rect(12, 14, 3, 1, c[0]).px(15, 14, c[0]).px(15, 13, c[0]);
  } else if (weapon === 'shotgun') {
    // two small dots
    p.px(8, 14, c[4]).px(18, 14, c[4]);
  } else {
    // diagonal black stripes across the hazard band
    for (let x = 4; x < 22; x++) {
      for (let y = 13; y < 16; y++) if ((x + y) % 4 < 2) p.px(x, y, BLACK);
    }
  }
}

function topMachineGun(p: Pix): void {
  // open top: brass ammo belt with bullet tips standing up out of the box
  p.box(3, 5, 20, 3, BRASS);
  for (let x = 5; x <= 19; x += 3) {
    p.rect(x, 3, 2, 2, COPPER);
    p.px(x, 3, COPPER_LIGHT);
  }
}

function topShotgun(p: Pix): void {
  // three red shells with brass caps stand in the box
  for (const x of [6, 11, 16]) {
    p.rect(x, 3, 4, 5, RED[2]);
    p.rect(x, 3, 1, 5, RED[1]);
    p.rect(x + 2, 3, 2, 5, RED[3]);
    p.rect(x, 2, 4, 1, BRASS[3]);
    p.px(x + 1, 2, BRASS[4]);
  }
}

function topRocket(p: Pix): void {
  // two rocket noses stick up out of the box: olive body, red nose cone
  for (const x of [7, 16]) {
    p.rect(x, 4, 3, 4, OLIVE[1]);
    p.rect(x, 4, 3, 1, OLIVE[2]);
    p.rect(x, 2, 3, 2, ROCKET_RED);
    p.px(x + 1, 1, ROCKET_RED_LIGHT);
  }
}

const TOP: Record<CrateWeapon, (p: Pix) => void> = { machinegun: topMachineGun, shotgun: topShotgun, rocket: topRocket };

function frame(weapon: CrateWeapon, glint: number): Pix {
  const p = new Pix(CRATE_W, CRATE_H);
  // wooden body with a lit top edge and dark base
  p.box(1, 8, 24, 13, WOOD);
  // plank seams
  p.rect(3, 12, 20, 1, WOOD[1]);
  p.rect(3, 16, 20, 1, WOOD[1]);
  // steel corner straps (top and bottom of each side)
  p.box(1, 8, 3, 13, STEEL);
  p.box(22, 8, 3, 13, STEEL);
  p.px(2, 9, STEEL[4]).px(23, 9, STEEL[4]);
  p.px(2, 19, STEEL[0]).px(23, 19, STEEL[0]);
  band(p, weapon);
  TOP[weapon](p);
  // moving glint over the top contents
  p.rect(glint, 5, 2, 3, GLINT);
  return p.outline(INK);
}

/** Idle frames for one weapon's crate: the glint moves across the top contents. */
export function buildCrateFrames(weapon: CrateWeapon = 'machinegun'): Record<string, Pix[]> {
  return { idle: GLINT_X.map((x) => frame(weapon, x)) };
}
