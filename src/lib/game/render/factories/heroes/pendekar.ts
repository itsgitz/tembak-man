// Pendekar: a martial-arts fighter in a maroon batik head cloth and black pangsi (approved design C).
// Identity: maroon head cloth with gold dots, black loose top, red-and-gold sash, bare chest in the V.

import { Pix, RAMPS, type Ramp } from '../../pixel/pix.js';
import { BODY_SHAPE, drawFarArm, faceBitmap, type HeroHead, type HeroSkin, type TorsoPose } from './skin.js';

const MAROON: Ramp = [0x2a0a12, 0x4e1420, 0x7a1e2c, 0xa8323a, 0xc85a4a];
const GOLD: Ramp = [0x6a4a10, 0x9a7a20, 0xc8a040, 0xe8c868, 0xfff0a0];
const BLACK: Ramp = [0x06060a, 0x14141e, 0x22222e, 0x30303e, 0x48485a];
const TROUSER: Ramp = [0x0a0c14, 0x14182a, 0x1e2a44, 0x2e4068, 0x4a6290];
const TROUSER_FAR: Ramp = [0x06070c, 0x0e1220, 0x161e36, 0x243252, 0x3a4e74];
const SKIN: Ramp = [0x3e2218, 0x6e4128, 0x9a6036, 0xbc8050, 0xdca070];
const SKIN_FAR: Ramp = [0x24130e, 0x3e2218, 0x5a3424, 0x7a4a2e, 0x946040];
const RED: Ramp = [0x4a0a14, 0x8a1420, 0xc0282a, 0xe04a3a, 0xffa050];
const CLOTH: Ramp = [0x4a4a5a, 0x8a8a9a, 0xc0c0cc, 0xe0e0ea, 0xffffff];

const HEAD_ROWS = [
  '.....MMM.MMM....',
  '...MMRRMMRRMM...',
  '..MRRgRRRRgRRM..',
  '.MRRRRRgRRRRRRM.',
  '.MRgRRRRRRRgRRRM',
  'MRRRRgRRRRRRRRMM',
  'YYYYYYYYYYYYYYY.',
  'HHtsSSSSSSSSSS..',
  'HHssSSSKKKKSKKK.',
  '.HtSsSSSWWKSWK..',
  '.HsSsSSSWWKSWK..',
  '..tssSSSSSSSSSS.',
  '...tsSSSSSStSSS.',
  '...ttsSHHHHHHH..',
  '....tssHSKKSH...',
  '.....ttssSSSs...',
];

const HEAD: HeroHead = {
  x: 23,
  y: 12,
  rows: HEAD_ROWS,
  palette: {
    S: 0xe0a470, s: 0xc08050, t: 0x8a5236, W: 0xffffff, K: 0x1a1016, H: 0x2a1a1c,
    M: 0x6a1428, R: 0xa8283a, g: 0xffd060, Y: 0xe0a838,
  },
  lookUpBrow: 8,
};

export const PENDEKAR: HeroSkin = {
  trouser: TROUSER,
  trouserFar: TROUSER_FAR,
  drawLowerLeg(p, kx, ky, ax, ay, far) {
    const skin = far ? SKIN_FAR : SKIN;
    const trousers = far ? TROUSER_FAR : TROUSER;
    p.capsule(kx, ky, ax, ay, 2.9, 2.4, trousers);
    p.ellipse(kx, ky, 2.3, 2.1, trousers, { dither: false });
    // bare foot with a white cloth wrap over the instep
    p.poly([[ax - 3, ay], [ax + 3, ay], [ax + 5, ay + 3], [ax + 5, ay + 4], [ax - 3, ay + 4]], skin);
    p.rect(ax - 3, ay + 1, 7, 1, CLOTH[far ? 1 : 3]);
    p.rect(ax - 2, ay + 3, 6, 1, CLOTH[far ? 0 : 2]);
  },
  head: HEAD,
  drawHead(p: Pix, flutter: number, lookUp: boolean) {
    // knot of the head cloth: two short pointed ends at the back
    const f = Math.min(1, flutter);
    p.poly([[24, 17], [16, 12 + f], [17, 17 + f], [23, 19]], MAROON, { shade: 3 });
    p.poly([[24, 18], [15, 20 - f], [18, 23 - f], [24, 20]], MAROON, { shade: 2 });
    faceBitmap(p, HEAD, lookUp);
  },
  drawBody(p: Pix, pose: TorsoPose, aim: boolean) {
    drawFarArm(p, aim, PENDEKAR.arm);
    // black loose pangsi top
    p.poly(BODY_SHAPE, BLACK);
    // open collar: bare chest in the V
    p.poly([[28, 28], [34, 28], [31, 35]], SKIN, { shade: 2 });
    p.line(28, 28, 31, 35, BLACK[0]);
    p.line(34, 28, 31, 35, BLACK[0]);
    // red-and-gold sash at the waist, with a short tail that flutters back
    const f = pose.flutter;
    p.poly([[24, 38], [39, 38], [39, 41], [24, 41]], RED);
    p.poly([[24, 39], [17, 40 + f], [14, 42 + f], [17, 43 + f], [24, 41]], RED);
    p.rect(24, 39, 15, 1, GOLD[2]);
    p.line(24, 39, 17, 40 + f, GOLD[2]);
  },
  arm: { sleeve: BLACK, forearm: SKIN, farArm: BLACK, farHand: SKIN_FAR },
  stock: RAMPS.wood,
};
