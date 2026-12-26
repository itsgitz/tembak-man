import { Pix } from '../pixel/pix.js';

// Ammo crate for the weapon pickup (presentation only). 26 x 22 px, drawn in side view.
// Wooden box with steel corner straps. The open top shows a brass ammo belt with bullet tips.
// A teal painted band carries a small bullet stencil. No letters.

export const CRATE_W = 26;
export const CRATE_H = 22;
const INK = 0x120c14;

const WOOD = [0x2e1a24, 0x4e2e22, 0x7a4a2a, 0xa86e3a, 0xd09a58] as const;
const STEEL = [0x2a2c44, 0x4a5068, 0x7c8498, 0xb4bccb, 0xe6ecf2] as const;
const BRASS = [0x5a3a10, 0x8a5a20, 0xc08a30, 0xe0b050, 0xfff0a0] as const;
const TEAL = [0x0e3a3c, 0x1a5a5a, 0x2a8a80, 0x40b0a0, 0x7ae0d0] as const;
const COPPER = 0xc8742e;
const COPPER_LIGHT = 0xe8905a;
const GLINT = 0xffffff;
/** Glint column (left pixel) on each idle frame. The glint crosses the brass belt. */
const GLINT_X = [4, 9, 14, 19] as const;

function frame(glint: number): Pix {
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
  // painted teal band with a bullet stencil in the middle
  p.rect(4, 13, 18, 3, TEAL[2]);
  p.rect(4, 13, 18, 1, TEAL[3]);
  p.rect(4, 15, 18, 1, TEAL[1]);
  p.rect(12, 14, 3, 1, TEAL[0]).px(15, 14, TEAL[0]).px(15, 13, TEAL[0]);
  // open top: brass ammo belt with bullet tips standing up out of the box
  p.box(3, 5, 20, 3, BRASS);
  for (let x = 5; x <= 19; x += 3) {
    p.rect(x, 3, 2, 2, COPPER);
    p.px(x, 3, COPPER_LIGHT);
  }
  // moving glint over the brass
  const gx = glint;
  p.rect(gx, 5, 2, 3, GLINT);
  return p.outline(INK);
}

export function buildCrateFrames(): Record<string, Pix[]> {
  return { idle: GLINT_X.map((x) => frame(x)) };
}
