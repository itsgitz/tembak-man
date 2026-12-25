// Caping: a cool farmer-hero under a wide woven straw hat (approved design A).
// Identity: golden straw, teal streaming scarf, indigo shirt, rolled beige trousers, bare feet.

import { Pix, RAMPS, type Ramp } from '../../pixel/pix.js';
import { BODY_SHAPE, drawFarArm, faceBitmap, type HeroHead, type HeroSkin, type TorsoPose } from './skin.js';

const STRAW: Ramp = [0x5a3a10, 0x8a5a1a, 0xb8822a, 0xe0ae48, 0xfcd878];
const TEAL: Ramp = [0x0a3a3e, 0x12666a, 0x1f9a98, 0x3cc4bc, 0x9ae8dc];

/**
 * A scarf tail as cloth: the centre line waves (sine across its length) and the width tapers
 * from w0 at the knot to w1 at the free end. Reads as soft cloth, not a flat blade.
 */
function scarfTail(p: Pix, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, amp: number, phase: number): void {
  const N = 8;
  const top: [number, number][] = [];
  const bottom: [number, number][] = [];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const wave = amp * Math.sin(t * Math.PI * 1.6 + phase) * t;
    const cx = x0 + dx * t + nx * wave;
    const cy = y0 + dy * t + ny * wave;
    const w = (w0 + (w1 - w0) * t) / 2;
    top.push([cx + nx * w, cy + ny * w]);
    bottom.push([cx - nx * w, cy - ny * w]);
  }
  p.poly([...top, ...bottom.reverse()], TEAL);
}
const INDIGO: Ramp = [0x14102e, 0x20204e, 0x2e3670, 0x44508a, 0x5e6ca6];
const TROUSER: Ramp = [0x3a2e1c, 0x5e4e32, 0x8a7448, 0xb09a64, 0xd4bc86];
const TROUSER_FAR: Ramp = [0x2a2214, 0x4a3e28, 0x6e5e3a, 0x8a7448, 0xa8905a];
const SKIN: Ramp = [0x4a2a1e, 0x7a4a2e, 0xa86e3e, 0xcc8e56, 0xeaae72];
const SKIN_FAR: Ramp = [0x2e1a16, 0x4a2c20, 0x6e4628, 0x8e6034, 0xa87a46];
const BAMBOO: Ramp = [0x3a3010, 0x6a5a20, 0x9a8a34, 0xc4b054, 0xe8d880];

const HEAD_ROWS = [
  'HHtttttttttttt..',
  'HHtssssssssssss.',
  'HHssSSSKKKKSKKK.',
  '.HtSsSSSWWKSWK..',
  '.HsSsSSSWWKSWK..',
  '..tssSSSSSSSSSS.',
  '...tsSSSSSStSSS.',
  '...ttsSSSSSSSS..',
  '....tssSKKKKS...',
  '.....ttssSSSs...',
];

const HEAD: HeroHead = {
  x: 23,
  y: 18,
  rows: HEAD_ROWS,
  palette: { S: 0xe0a470, s: 0xc08050, t: 0x8a5236, W: 0xffffff, K: 0x1a1016, H: 0x2a1a1c },
  lookUpBrow: 2,
};


export const CAPING: HeroSkin = {
  trouser: TROUSER,
  trouserFar: TROUSER_FAR,
  drawLowerLeg(p, kx, ky, ax, ay, far) {
    const skin = far ? SKIN_FAR : SKIN;
    const trousers = far ? TROUSER_FAR : TROUSER;
    // bare shin below the rolled cuff
    p.capsule(kx, ky, ax, ay, 2.7, 2.2, skin);
    // rolled cuff at the knee, lit beige
    p.ellipse(kx, ky, 2.4, 2.1, trousers, { dither: false });
    // bare foot, toe points right, with a leather sandal strap and sole
    p.poly([[ax - 3, ay], [ax + 3, ay], [ax + 5, ay + 3], [ax + 5, ay + 4], [ax - 3, ay + 4]], skin);
    p.line(ax - 3, ay + 2, ax + 3, ay + 2, RAMPS.leather[1]);
    p.rect(ax - 3, ay + 4, 8, 1, RAMPS.leather[0]);
  },
  head: HEAD,
  drawHead(p: Pix, _flutter: number, lookUp: boolean) {
    faceBitmap(p, HEAD, lookUp);
    // Wide woven straw hat (caping), worn low. On aim-up it tips back: the front brim rises.
    const f = lookUp ? -2 : 0;
    const b = lookUp ? 1 : 0;
    // dark underside, a thin lens below the cone
    p.poly([[12, 18 + b], [51, 18 + f], [44, 20 + f], [30, 21], [18, 20 + b]], [0x2a1a08]);
    // cone: lit left face, mid front, shaded right face
    const ax = lookUp ? 29 : 31;
    const ay = 5;
    p.poly([[ax, ay], [ax + 2, ay], [51, 17 + f], [50, 19 + f], [30, 19], [13, 19 + b], [12, 17 + b]], [STRAW[2]]);
    p.poly([[ax, ay], [ax + 1, ay], [30, 18], [13, 18 + b], [12, 17 + b]], [STRAW[3]]);
    p.poly([[ax, ay], [ax + 1, ay], [24, 17], [15, 17 + b]], [STRAW[4]]);
    p.poly([[ax + 2, ay + 1], [51, 17 + f], [50, 18 + f], [41, 18 + f]], [STRAW[1]]);
    // weave: two curved bands that follow the brim, and the rim line
    for (const k of [0.45, 0.75]) {
      const L = [ax + (12 - ax) * k, ay + (17 + b - ay) * k];
      const R = [ax + 1 + (51 - ax - 1) * k, ay + (17 + f - ay) * k];
      const M = [ax + 0.5, (L[1] + R[1]) / 2 + 2];
      p.line(Math.round(L[0]) + 1, Math.round(L[1]), Math.round(M[0]), Math.round(M[1]), STRAW[1]);
      p.line(Math.round(M[0]), Math.round(M[1]), Math.round(R[0]) - 1, Math.round(R[1]), STRAW[0]);
    }
    p.rect(ax, ay - 1, 2, 1, STRAW[4]);
  },
  drawBody(p: Pix, pose: TorsoPose, aim: boolean) {
    drawFarArm(p, aim, CAPING.arm);
    // teal scarf streams back from the neck. Two tails, lifted by the flutter cycle.
    const f = pose.flutter;
    scarfTail(p, 25, 30, 5, 33 + f, 3.4, 0.6, 1.5, 0);
    scarfTail(p, 24, 35, 6, 40 - f, 2.8, 0.5, 1.2, Math.PI);
    // indigo short-sleeve shirt
    p.poly(BODY_SHAPE, INDIGO);
    // scarf knot at the collar, shirt seam
    p.poly([[29, 28], [33, 28], [31, 32]], TEAL, { shade: 3 });
    p.line(31, 32, 31, 40, INDIGO[0]);
    // breast pocket patches
    p.box(24, 33, 5, 4, INDIGO);
    p.box(34, 33, 5, 4, INDIGO);
    // leather hip pouch, belt with buckle
    p.box(35, 36, 4, 4, RAMPS.leather);
    p.rect(24, 40, 15, 2, RAMPS.leather[2]);
    p.rect(31, 40, 3, 2, RAMPS.steel[3]);
  },
  arm: { sleeve: INDIGO, forearm: SKIN, farArm: SKIN_FAR, farHand: SKIN_FAR },
  stock: BAMBOO,
};
