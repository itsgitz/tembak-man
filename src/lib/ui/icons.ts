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
