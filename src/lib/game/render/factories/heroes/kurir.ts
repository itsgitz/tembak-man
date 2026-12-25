// Kurir: a courier on a riding helmet, orange jacket, navy trousers and a delivery pack (approved design B).
// Identity: orange open-face helmet with a teal visor, orange jacket, navy pack, cream reflective stripes.

import { Pix, RAMPS, type Ramp } from '../../pixel/pix.js';
import { BODY_SHAPE, drawFarArm, faceBitmap, type HeroHead, type HeroSkin, type TorsoPose } from './skin.js';

const ORANGE: Ramp = [0x5a1a08, 0x8a2e10, 0xc4501a, 0xe8782a, 0xffa650];
const NAVY: Ramp = [0x0c1230, 0x1a2448, 0x2a3a68, 0x3e5088, 0x5a6ea8];
// lighter trousers for the legs, so the lower body is not one dark mass against the pack
const LEG: Ramp = [0x1c2a4e, 0x2e4274, 0x4a64a0, 0x6c88c4, 0x9cb4e4];
const CREAM: Ramp = [0x8a7a5a, 0xb8a880, 0xe0d4a8, 0xf4ecd0, 0xfffaf0];
const SHOE: Ramp = [0x0a0e20, 0x161e3c, 0x26325a, 0x3a4a78, 0x5a6c96];
const LEG_FAR: Ramp = [0x141e3a, 0x223258, 0x34497c, 0x4a5f92, 0x6478a6];
const SKIN: Ramp = [0x5a3424, 0x8a5a3a, 0xb07a52, 0xd69c6c, 0xf2c08a];
const SKIN_FAR: Ramp = [0x2e1a16, 0x4a2c20, 0x6e4628, 0x8e6034, 0xa87a46];

const HEAD_ROWS = [
  '....oOOOOOOo....',
  '..oOOYYYOOOOOo..',
  '.oOYYYOOOOOOOOo.',
  '.OOYYOOOOOOOOOOo',
  'oOOCCCCCCCCCCCCc',
  'oOOccccccccccccc',
  'oOOOOTTTTTTTTTTT',
  'oOOOoUUUUUUUUUU.',
  'oOOOosSSKKKSKK..',
  'oOOOosSSWWKSWK..',
  'oOOOosSSWWKSWK..',
  'oOOOosSSSSSSSSS.',
  '.oOOosSSSSStSSS.',
  '.oOOOosSSSSSSS..',
  '..oOOosSKKKKs...',
  '....NNNsSSSs....',
];

const HEAD: HeroHead = {
  x: 23,
  y: 12,
  rows: HEAD_ROWS,
  palette: {
    S: 0xe0a470, s: 0xc08050, t: 0x8a5236, W: 0xffffff, K: 0x1a1016, H: 0x2a1a1c,
    o: 0xa83a14, O: 0xf07a28, Y: 0xffb868, C: 0xfff4d8, c: 0xc8b48c, T: 0x9af0e0, U: 0x2a8a92, N: 0x1a2040,
  },
  lookUpBrow: 8,
};

export const KURIR: HeroSkin = {
  trouser: LEG,
  trouserFar: LEG_FAR,
  drawLowerLeg(p, kx, ky, ax, ay, far) {
    const trousers = far ? LEG_FAR : LEG;
    // shin is lighter than the navy pack, so the lower body reads as legs
    p.capsule(kx, ky, ax, ay, 2.9, 2.4, trousers);
    p.ellipse(kx, ky, 2.3, 2.1, far ? LEG_FAR : LEG, { dither: false });
    // chunky shoe: dark navy upper, white sole
    const upper = far ? [SHOE[0], SHOE[1], SHOE[2], SHOE[3], SHOE[3]] : SHOE;
    p.poly([[ax - 4, ay - 1], [ax + 3, ay - 1], [ax + 6, ay + 3], [ax + 6, ay + 4], [ax - 4, ay + 4]], upper);
    p.rect(ax - 4, ay + 3, 10, 2, far ? CREAM[2] : CREAM[4]);
  },
  head: HEAD,
  drawHead(p: Pix, _flutter: number, lookUp: boolean) {
    faceBitmap(p, HEAD, lookUp);
  },
  drawBody(p: Pix, _pose: TorsoPose, aim: boolean) {
    // delivery pack: small square box on the back, bobs with the torso
    p.box(13, 27, 9, 12, NAVY);
    p.rect(14, 31, 7, 2, CREAM[3]); // cream label stripe
    p.line(22, 28, 26, 34, NAVY[1]); // shoulder strap from the pack
    drawFarArm(p, aim, KURIR.arm);
    // orange riding jacket
    p.poly(BODY_SHAPE, ORANGE);
    // navy collar, zip, pale reflective stripes, navy pocket and belt
    p.poly([[29, 28], [33, 28], [31, 32]], NAVY, { shade: 2 });
    p.line(31, 32, 31, 40, ORANGE[0]);
    p.rect(24, 33, 15, 1, CREAM[4]);
    p.rect(24, 34, 15, 1, CREAM[2]);
    p.box(25, 36, 4, 3, NAVY);
    p.rect(24, 40, 15, 2, NAVY[1]);
    p.rect(31, 40, 3, 2, CREAM[4]); // buckle
  },
  arm: { sleeve: NAVY, forearm: SKIN, farArm: NAVY, farHand: SKIN_FAR },
  stock: ORANGE,
};
