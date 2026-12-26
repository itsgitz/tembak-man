import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

// Rescued prisoner: a young village mechanic (presentation only). Pure: no three, no DOM.
// 40 x 48 px, side view facing right, at the scale of the heroes. Short dark hair, an orange headband
// with a knot, a green apron over a white t-shirt, rolled denim trousers and sandals.
// Tied: rope holds the body to a bamboo post. Freed: the rope is on the ground and the arms go up.

export const PRISONER_FRAME_W = 40;
export const PRISONER_FRAME_H = 48;
export const PRISONER_TIED_FRAMES = 4;
export const PRISONER_FREED_FRAMES = 3;
export const PRISONER_RUN_FRAMES = 6;

const INK = 0x120c14;
const SKIN: Ramp = [0x5a3424, 0x8a5236, 0xc08050, 0xe0a470, 0xf4c898];
const SHIRT: Ramp = [0x5c6478, 0x98a0b4, 0xcdd3de, 0xeef1f6, 0xffffff];
const APRON: Ramp = [0x12382c, 0x1e5a40, 0x2e8054, 0x4aa86a, 0x7ccf88];
const DENIM: Ramp = [0x1a2238, 0x2a3a5a, 0x3e5a80, 0x5e7ea8, 0x86a4c8];
const DENIM_FAR: Ramp = [0x10162a, 0x1a2540, 0x283c5c, 0x3c5478, 0x506a90];
const SKIN_FAR: Ramp = [0x3e2218, 0x5a3424, 0x8a5236, 0xa86c48, 0xc08050];
const ROPE: Ramp = [0x4a2e10, 0x8a5c26, 0xc89a50, 0xe8c47c, 0xfff0b8];
const BAMBOO: Ramp = [0x2a3a14, 0x46602a, 0x7a9a44, 0xa8c860, 0xd4e890];

const FACE = { K: 0x241826, k: 0x3c2a3e, O: 0xf08a30, o: 0xb8501c, S: 0xe0a470, s: 0xc08050, t: 0x8a5236, W: 0xffffff, E: 0x1a1016, M: 0x7a2424, R: 0xd05a50 };

// 15 px wide. Rows 7..9 hold the brow and eyes; the last rows hold the mouth.
const TOP = [
  '....KKKKKKK....',
  '..KKkkKKkkKKK..',
  '.KKkKKKKKKkKKK.',
  '.KKKKKKKKKKKKK.',
  '.OOOOOOOOOOOOO.',
  '.ooooooooooooo.',
];
const EYES = {
  open: ['.KKsSSSEESSEE..', '.KtsSSSWESSWE..', '.sSsSSSWESSWE..'],
  back: ['.KKsSSSEESSEE..', '.KtsSSSEWSSEW..', '.sSsSSSEWSSEW..'],
  shut: ['.KKsSSSSSSSSS..', '.KtsSSSSSSSSS..', '.sSsSSSEESSEE..'],
  happy: ['.KKsSSSSSSSSS..', '.KtsSSSEESSEE..', '.sSsSSEssEsssE.'],
};
const JAW = {
  shut: ['..tsSSSSSSSSSs.', '..ttsSSSSSSSs..', '...tssSSEEEs...', '....ttsssss....'],
  shout: ['..tsSSSSSSSSSs.', '..ttsSSSEEEEs..', '...tssSSMRRE...', '....ttssMMM....'],
  smile: ['..tsSSSSSSSSSs.', '..ttsSSESSSEs..', '...tssSSWWWE...', '....ttsssss....'],
};

interface Head { dx: number; dy: number; eyes: keyof typeof EYES; jaw: keyof typeof JAW }

function drawHead(p: Pix, x: number, y: number, h: Head, flutter: number): void {
  // headband knot: two tails at the back of the head
  p.poly([[x + 2, y + 4], [x - 4, y + 3 + flutter], [x - 3, y + 6 + flutter], [x + 2, y + 6]], [0x7a2a10, 0xb8501c, 0xf08a30], { shade: 2 });
  p.poly([[x + 2, y + 5], [x - 2, y + 9 - flutter], [x, y + 10 - flutter], [x + 3, y + 6]], [0x7a2a10, 0xb8501c, 0xf08a30], { shade: 1 });
  p.bitmap(x, y, [...TOP, ...EYES[h.eyes], ...JAW[h.jaw]], FACE);
}

/** One leg from the hip: thigh angle and knee bend in radians (0 = straight down, + = forward). */
function drawLeg(p: Pix, hx: number, hy: number, thigh: number, bend: number, far: boolean): void {
  const kx = hx + Math.sin(thigh) * 6.5;
  const ky = hy + Math.cos(thigh) * 6.5;
  const shin = thigh - bend;
  const ax = kx + Math.sin(shin) * 6;
  const ay = ky + Math.cos(shin) * 6;
  const denim = far ? DENIM_FAR : DENIM;
  const skin = far ? SKIN_FAR : SKIN;
  p.capsule(kx, ky, ax, ay, 1.9, 1.6, skin);
  p.capsule(hx, hy, kx, ky, 3, 2.7, denim);
  p.capsule(kx - 0.6, ky + 1, kx + 0.8, ky + 1, 2.3, 2.3, [denim[3], denim[4]]); // rolled cuff
  // sandal: sole and one strap
  p.rect(Math.round(ax) - 2, Math.round(ay) + 1, 6, 1, skin[3]);
  p.rect(Math.round(ax) - 2, Math.round(ay) + 2, 7, 1, RAMPS.leather[far ? 1 : 2]);
  p.px(Math.round(ax) + 1, Math.round(ay) + 1, RAMPS.leather[3]);
}

function drawBody(p: Pix, x: number, y: number, lean: number): void {
  // white t-shirt, then the apron with its bib, strap and pocket
  p.poly([[x - 6 + lean, y], [x + 5 + lean, y], [x + 6 + lean, y + 4], [x + 5, y + 14], [x - 6, y + 14], [x - 7 + lean, y + 4]], SHIRT);
  p.poly([[x - 1 + lean, y + 2], [x + 5 + lean, y + 2], [x + 6, y + 9], [x + 6, y + 18], [x - 3, y + 18], [x - 2, y + 9]], APRON);
  p.line(x - 1 + lean, y, x + lean, y + 2, APRON[1]);
  p.line(x - 6, y + 10, x - 2, y + 10, APRON[1]); // apron string
  p.rect(x, y + 12, 5, 3, APRON[1]);
  p.rect(x, y + 12, 5, 1, APRON[4]);
}

function drawArm(p: Pix, sx: number, sy: number, ex: number, ey: number, hx: number, hy: number, far: boolean): void {
  const skin = far ? SKIN_FAR : SKIN;
  p.capsule(ex, ey, hx, hy, 1.9, 1.6, skin);
  p.capsule(sx, sy, ex, ey, 2.6, 2.2, far ? [SHIRT[0], SHIRT[1], SHIRT[2]] : SHIRT);
  p.ellipse(hx, hy, 1.9, 1.9, skin, { dither: false });
}

function tied(i: number): Pix {
  const p = new Pix(PRISONER_FRAME_W, PRISONER_FRAME_H);
  const pull = [0, 1, 2, 1][i]; // the body strains away from the post
  const head: Head = [
    { dx: 0, dy: 0, eyes: 'open', jaw: 'shut' },
    { dx: 0, dy: 0, eyes: 'back', jaw: 'shut' },
    { dx: 1, dy: 1, eyes: 'shut', jaw: 'shout' },
    { dx: 0, dy: 0, eyes: 'open', jaw: 'shout' },
  ][i] as Head;
  // bamboo post, taller than the prisoner's shoulders
  p.box(9, 6, 6, 42, BAMBOO);
  for (const y of [14, 26, 38]) { p.rect(8, y, 8, 1, BAMBOO[4]); p.rect(8, y + 1, 8, 1, BAMBOO[0]); }
  p.rect(10, 6, 4, 1, BAMBOO[4]);
  drawLeg(p, 21, 32, 0.12, 0.1, true);
  drawLeg(p, 18, 32, -0.12 + pull * 0.05, 0.05, false);
  const x = 20 + pull;
  drawBody(p, x, 18, 0);
  drawHead(p, x - 6 + head.dx, 5 + head.dy, head, 0);
  // near arm pulled back behind the post, held by the rope
  drawArm(p, x - 4, 21, x - 8, 27, 10, 31, false);
  // three rope turns round the body and the post
  for (const [y, sag] of [[22, 0], [26, 1], [30, 0]] as const) {
    p.line(7, y, x + 6, y + sag, ROPE[3]);
    p.line(7, y + 1, x + 6, y + 1 + sag, ROPE[1]);
    for (let rx = 8; rx < x + 6; rx += 3) p.px(rx, y + (rx > 14 ? sag : 0), ROPE[4]);
  }
  // knot and loose end
  p.ellipse(8, 27, 2, 2, ROPE, { dither: false });
  p.line(7, 29, 5, 34 + (i % 2), ROPE[2]);
  return p.outline(INK);
}

function freed(i: number): Pix {
  const p = new Pix(PRISONER_FRAME_W, PRISONER_FRAME_H);
  const hop = [0, 1, 3][i];
  // the cut rope lies on the ground
  p.line(6, 47, 14, 46, ROPE[3]).line(14, 47, 24, 47, ROPE[1]).line(26, 46, 33, 47, ROPE[2]);
  drawLeg(p, 21, 32 - hop, 0.25, i === 2 ? 0.7 : 0.15, true);
  drawLeg(p, 18, 32 - hop, -0.15, i === 2 ? 0.5 : 0, false);
  const y = 18 - hop;
  const hands = ([[33, 27, 8, 28], [33, 11, 7, 11], [31, 7, 8, 6]] as const)[i];
  drawArm(p, 24, y + 3, 30, y + (i ? 0 : 5), hands[0], hands[1], true);
  drawBody(p, 20, y, 0);
  drawHead(p, 14, 5 - hop, { dx: 0, dy: 0, eyes: 'happy', jaw: i ? 'smile' : 'shout' }, i);
  drawArm(p, 16, y + 3, 10, y + (i ? 1 : 5), hands[2], hands[3], false);
  return p.outline(INK);
}

function run(i: number): Pix {
  const p = new Pix(PRISONER_FRAME_W, PRISONER_FRAME_H);
  const a = (i / PRISONER_RUN_FRAMES) * Math.PI * 2;
  const leg = (phase: number): [number, number] => [Math.sin(phase) * 0.95 + 0.1, 0.25 + Math.max(0, Math.cos(phase)) * 1.35];
  const bob = i % 3 === 1 ? 1 : 0;
  const [t1, k1] = leg(a + Math.PI);
  const [t2, k2] = leg(a);
  const y = 18 - bob;
  const swing = Math.sin(a);
  drawArm(p, 23, y + 3, 22 + swing * 5, y + 8, 27 + swing * 6, y + 7 - swing * 2, true);
  drawLeg(p, 20, 32 - bob, t1, k1, true);
  drawLeg(p, 19, 32 - bob, t2, k2, false);
  drawBody(p, 19, y, 2);
  drawHead(p, 16, 5 - bob, { dx: 0, dy: 0, eyes: 'open', jaw: 'smile' }, i % 2);
  drawArm(p, 18, y + 3, 17 - swing * 5, y + 8, 22 - swing * 6, y + 8 + swing * 2, false);
  return p.outline(INK);
}

const times = (n: number, draw: (i: number) => Pix): Pix[] => Array.from({ length: n }, (_, i) => draw(i));

export function buildPrisonerFrames(): Record<'tied' | 'freed' | 'run', Pix[]> {
  return {
    tied: times(PRISONER_TIED_FRAMES, tied),
    freed: times(PRISONER_FREED_FRAMES, freed),
    run: times(PRISONER_RUN_FRAMES, run),
  };
}
