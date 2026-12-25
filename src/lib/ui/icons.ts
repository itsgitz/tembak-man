import { Pix, RAMPS } from '../game/render/pixel/pix.js';

// Pixel HUD icons (presentation only).

/** Soldier helmet, 12x10 px. */
export function helmetIcon(): Pix {
  return new Pix(12, 10)
    .ellipse(6, 5, 5.2, 4.4, RAMPS.olivePaint)
    .rect(1, 6, 10, 2, RAMPS.olivePaint[1])
    .rect(3, 3, 3, 1, 0xfff0c0)
    .outline(0x120c14);
}

/** Speaker, 11x10 px. On = two sound waves; off = cross. */
export function speakerIcon(muted: boolean): Pix {
  const p = new Pix(11, 10)
    .rect(1, 3, 2, 4, 0xe6ecf2)
    .poly([[3, 3], [6, 0], [6, 9], [3, 6]], RAMPS.steel, { shade: 4 });
  if (muted) {
    for (let i = 0; i < 4; i++) {
      p.px(7 + i, 2 + i, 0xff5a4a);
      p.px(10 - i, 2 + i, 0xff5a4a);
    }
  } else {
    p.px(8, 3, 0xe6ecf2).px(9, 2, 0xe6ecf2).px(9, 4, 0xe6ecf2).px(10, 1, 0xe6ecf2);
    p.px(8, 6, 0xe6ecf2).px(9, 7, 0xe6ecf2).px(9, 5, 0xe6ecf2).px(10, 8, 0xe6ecf2);
  }
  return p.outline(0x120c14);
}

const INK = 0x120c14;

/** Hero face for the lives counter, 12x12 px: brown hair, red bandana, skin, eyes, mouth. */
export function heroFaceIcon(): Pix {
  return new Pix(12, 12).bitmap(0, 0, [
    '...HHHHHH...',
    '..HHHHHHHH..',
    '.HHRRRRRRHH.',
    '.HRRRRRRRRH.',
    '.HSSSSSSSSH.',
    '.HSESSSSESH.',
    '.HSSSSSSSSH.',
    '..SSSMMSSS..',
    '..SSSSSSSS..',
    '...SSSSSS...',
  ], { H: 0x5a3a1e, R: 0xd8302a, S: 0xf0b890, E: INK, M: 0x8a4a3a }).outline(INK);
}

/** Grenade for the ammo counter, 9x11 px: olive body, steel cap, lever. */
export function grenadeIcon(): Pix {
  const p = new Pix(9, 11);
  p.ellipse(4, 6.5, 4, 4, RAMPS.olivePaint);
  p.rect(2, 2, 5, 2, 0x7c8498).rect(3, 1, 3, 1, 0xb4bccb);
  p.rect(6, 0, 3, 2, 0xe6ecf2);
  return p.outline(INK);
}

// Touch-button icons are dark ink on the beige buttons: solid shapes with no thin strokes.
const DARK = 0x2b1d14;
const BRASS_LIGHT = 0xfff0a0;
const BRASS = 0xe0b050;
const BRASS_SHADE = 0x8a5a20;
const COPPER = 0xc8742e;
const COPPER_LIGHT = 0xe8905a;
const SPARK = 0xfff0c0;

/** Solid triangle pointing left, 9x9 px. Apex at the left centre, wide base on the right. */
export function arrowLeftIcon(): Pix {
  const p = new Pix(9, 9);
  for (let x = 0; x < 9; x++) {
    const half = Math.floor(x / 2);
    for (let y = 4 - half; y <= 4 + half; y++) p.px(x, y, DARK);
  }
  return p;
}

/** Solid triangle pointing right, 9x9 px. */
export function arrowRightIcon(): Pix {
  const p = new Pix(9, 9);
  for (let x = 0; x < 9; x++) {
    const half = Math.floor((8 - x) / 2);
    for (let y = 4 - half; y <= 4 + half; y++) p.px(x, y, DARK);
  }
  return p;
}

/** Solid block arrow pointing up, 11x11 px: a wide head over a thick shaft. Used for JUMP. */
export function jumpIcon(): Pix {
  const p = new Pix(11, 11);
  for (let r = 0; r <= 5; r++) for (let x = 5 - r; x <= 5 + r; x++) p.px(x, r, DARK);
  for (let y = 5; y <= 10; y++) for (let x = 3; x <= 7; x++) p.px(x, y, DARK);
  return p;
}

/** Crosshair ring with an up arrowhead inside it, 11x11 px. Used for AIM (hold to aim up). */
export function gunUpIcon(): Pix {
  const p = new Pix(11, 11);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
    const d = Math.hypot(x - 5, y - 5);
    if (d >= 3.6 && d <= 5) p.px(x, y, DARK);
  }
  // arrowhead inside the ring: apex at the top, then a shaft down the middle
  p.px(5, 2, DARK);
  for (let x = 4; x <= 6; x++) p.px(x, 3, DARK);
  for (let x = 3; x <= 7; x++) p.px(x, 4, DARK);
  for (let y = 5; y <= 8; y++) for (let x = 4; x <= 6; x++) p.px(x, y, DARK);
  return p;
}

/** Bullet facing right, 19x8 px, with two speed lines behind it. Brass case, copper pointed tip. */
export function bulletIcon(): Pix {
  const p = new Pix(19, 8);
  // speed lines
  for (let x = 0; x <= 2; x++) { p.px(x, 1, SPARK); p.px(x, 6, SPARK); }
  // brass case: highlight, body, shade
  for (let x = 4; x <= 12; x++) {
    p.px(x, 2, BRASS_LIGHT); p.px(x, 3, BRASS); p.px(x, 4, BRASS); p.px(x, 5, BRASS_SHADE);
  }
  p.px(4, 2, BRASS_SHADE).px(4, 3, BRASS_SHADE).px(4, 4, BRASS_SHADE).px(4, 5, BRASS_SHADE);
  // copper pointed nose
  for (let x = 13; x <= 15; x++) for (let y = 2; y <= 5; y++) p.px(x, y, COPPER);
  for (let y = 3; y <= 4; y++) p.px(16, y, COPPER);
  p.px(17, 3, COPPER_LIGHT).px(17, 4, COPPER);
  p.px(13, 2, COPPER_LIGHT);
  return p.outline(INK);
}
