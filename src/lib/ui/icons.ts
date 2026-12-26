import { DEFAULT_HERO, type HeroId } from '../game/heroes.js';
import type { WeaponId } from '../game/weapons.js';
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

/** Pause: two solid light bars, 11x10 px, with a steel shade on the right edge of each bar. */
export function pauseIcon(): Pix {
  const p = new Pix(11, 10)
    .rect(2, 2, 3, 6, 0xe6ecf2).rect(4, 2, 1, 6, 0xb4bccb)
    .rect(6, 2, 3, 6, 0xe6ecf2).rect(8, 2, 1, 6, 0xb4bccb);
  return p.outline(INK);
}

// Hero faces for the lives counter, 12x12 px. Each hero keeps its headgear: caping's straw hat,
// kurir's orange helmet with a teal visor, pendekar's maroon head cloth with gold dots.
const HERO_FACES: Record<HeroId, () => Pix> = {
  caping: () => new Pix(12, 12)
    .bitmap(0, 0, ['.YYYYYYYYYY.', 'YYYYYYYYYYYY', 'BBBBBBBBBBBB', '..SSSSSSSS..', '.SSSSSSSSSS.', '.SESSSSESSS.', '.SSSSSSSSSS.', '..SSSMMSSS..', '...SSSSSS...'], { Y: 0xfcd878, B: 0x8a5a1a, S: 0xf0b890, E: INK, M: 0x8a4a3a })
    .outline(INK),
  kurir: () => new Pix(12, 12)
    .bitmap(0, 0, ['...OOOOOO...', '..OOOOOOOO..', '.OOOCCCCOOO.', '.OOOTTTTOOO.', '.SSSSSSSSSS.', '.SESSSSESSS.', '..SSSSSSSS..', '..SSSMMSSS..', '...SSSSSS...'], { O: 0xf07a28, C: 0xfff4d8, T: 0x2a8a92, S: 0xf0b890, E: INK, M: 0x8a4a3a })
    .outline(INK),
  pendekar: () => new Pix(12, 12)
    .bitmap(0, 0, ['..MMRRMMRRM.', '.MRRgRRgRRM.', 'YYYYYYYYYYYY', '.SSSSSSSSSS.', '.SESSSSESSS.', '.SSSSSSSSSS.', '..SSSmmSSS..', '..SSSSSSSS..', '...SSSSSS...'], { M: 0x6a1428, R: 0xa8283a, g: 0xffd060, Y: 0xe0a838, S: 0xf0b890, E: INK, m: 0x8a4a3a })
    .outline(INK),
};

/** Hero face for the lives counter, 12x12 px. */
export function heroFaceIcon(hero: HeroId = DEFAULT_HERO): Pix {
  return HERO_FACES[hero]();
}

// Weapon icons for the HUD, side view, at most 18 x 9 px. Drawn at scale 2 on the screen.
const WEAPON_ICONS: Record<WeaponId, () => Pix> = {
  // pistol: slide over a short barrel, angled grip
  pistol: () => new Pix(12, 8)
    .box(1, 1, 9, 3, RAMPS.gunmetal)
    .rect(9, 2, 2, 1, RAMPS.gunmetal[4])
    .poly([[2, 4], [6, 4], [5, 7], [3, 7]], RAMPS.wood, { shade: 2 })
    .outline(INK),
  // machine gun: long receiver, box magazine, wooden stock, bright barrel tip
  machinegun: () => new Pix(18, 9)
    .box(4, 2, 10, 3, RAMPS.gunmetal)
    .rect(0, 3, 4, 2, RAMPS.wood[2])
    .rect(9, 5, 3, 3, RAMPS.steel[2])
    .rect(7, 5, 2, 2, RAMPS.gunmetal[3])
    .rect(14, 3, 3, 1, RAMPS.steel[4])
    .poly([[7, 5], [11, 5], [11, 8], [8, 8]], RAMPS.steel, { shade: 2 })
    .outline(INK),
  // shotgun: two long barrels side by side, a wooden pump under them, a wooden stock at the back
  shotgun: () => new Pix(18, 9)
    .rect(3, 0, 13, 2, RAMPS.gunmetal[3])
    .rect(3, 1, 13, 1, RAMPS.gunmetal[0])
    .rect(14, 2, 2, 2, RAMPS.gunmetal[2])
    .rect(7, 4, 5, 2, RAMPS.wood[3])
    .rect(0, 4, 5, 3, RAMPS.wood[2])
    .rect(0, 6, 2, 1, RAMPS.wood[1])
    .outline(INK),
  // rocket: a thick olive tube with a flared tail fin set, and a red nose cone at the front
  rocket: () => new Pix(18, 9)
    .rect(1, 0, 3, 1, RAMPS.gunmetal[2])
    .rect(1, 8, 3, 1, RAMPS.gunmetal[2])
    .rect(0, 2, 3, 5, RAMPS.gunmetal[2])
    .rect(3, 2, 11, 5, RAMPS.olivePaint[2])
    .rect(4, 3, 9, 1, RAMPS.olivePaint[4])
    .rect(14, 2, 2, 5, 0xc83a2a)
    .rect(16, 3, 1, 3, 0xe85a40)
    .outline(INK),
};

/** Weapon icon for the HUD, at most 18 x 9 px. */
export function weaponIcon(id: WeaponId): Pix {
  return WEAPON_ICONS[id]();
}

/** Infinity sign for unlimited ammo, 13x7 px. */
export function infinityIcon(): Pix {
  return new Pix(13, 7).bitmap(0, 0, [
    '.............', '..###...###..', '.#...#.#...#.', '.#....#....#.', '.#...#.#...#.', '..###...###..', '.............',
  ], { '#': 0xffffff }).outline(INK);
}

/** Tank cannon shell, 9x12 px: brass case with a rim, copper nose. */
export function shellIcon(): Pix {
  const p = new Pix(9, 12);
  // brass case
  p.rect(2, 5, 5, 6, 0xe0b050);
  p.rect(2, 5, 1, 6, 0xfff0a0);
  p.rect(6, 5, 1, 6, 0x8a5a20);
  // rim at the base
  p.rect(1, 10, 7, 2, 0xc8742e);
  p.rect(1, 10, 7, 1, 0xfff0a0);
  // copper pointed nose
  p.poly([[2, 5], [2, 3], [4, 0], [6, 3], [6, 5]], [0x8a3a14, 0xc8742e, 0xe8905a, 0xffd0a0]);
  return p.outline(INK);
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

/** Jumping person, 15x15 px: dark figure with a raised arm, one knee up, one leg back, and speed lines below. */
export function jumpIcon(): Pix {
  return new Pix(15, 15).bitmap(0, 0, [
    '.......###.....',
    '.......###..##.',
    '.......###.##..',
    '.....##...##...',
    '....#######....',
    '...######......',
    '..##.####......',
    '..##.#####.....',
    '.....#######...',
    '....###..###...',
    '...###...##....',
    '.###.....##....',
    '.##............',
    '.......##......',
    '...##......##..',
  ], { '#': DARK });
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
