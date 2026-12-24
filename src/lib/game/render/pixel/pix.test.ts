import { test, expect, describe } from 'bun:test';
import { Pix, RAMPS, rng } from './pix.js';

const alphaOf = (p: Pix, x: number, y: number) => p.get(x, y)[3];

describe('Pix basics', () => {
  test('starts fully transparent and sizes data as RGBA', () => {
    const p = new Pix(3, 2);
    expect(p.data.length).toBe(3 * 2 * 4);
    expect(p.get(1, 1)).toEqual([0, 0, 0, 0]);
  });

  test('px writes colour and alpha; out-of-bounds is ignored', () => {
    const p = new Pix(2, 2).px(1, 0, 0x102030).px(-1, 0, 0xffffff).px(9, 9, 0xffffff);
    expect(p.get(1, 0)).toEqual([0x10, 0x20, 0x30, 255]);
    expect(p.get(0, 0)[3]).toBe(0);
    p.px(0, 1, 0xffffff, 128);
    expect(p.get(0, 1)[3]).toBe(128);
  });

  test('px floors fractional coordinates', () => {
    const p = new Pix(2, 2).px(0.9, 1.2, 0xabcdef);
    expect(p.get(0, 1)).toEqual([0xab, 0xcd, 0xef, 255]);
  });

  test('rect and line fill the expected pixels', () => {
    const p = new Pix(4, 4).rect(1, 1, 2, 2, 0xff0000).line(0, 0, 3, 0, 0x00ff00);
    expect(alphaOf(p, 2, 2)).toBe(255);
    expect(p.get(0, 0)).toEqual([0, 255, 0, 255]);
    expect(p.get(3, 0)).toEqual([0, 255, 0, 255]);
    expect(alphaOf(p, 0, 3)).toBe(0);
  });

  test('constructor rejects non-integer sizes', () => {
    expect(() => new Pix(2.5, 2)).toThrow();
  });
});

describe('shaded primitives', () => {
  test('ellipse paints only inside the ellipse and uses ramp colours only', () => {
    const ramp = RAMPS.skin;
    const p = new Pix(20, 20).ellipse(10, 10, 6, 6, ramp);
    expect(alphaOf(p, 10, 10)).toBe(255);
    expect(alphaOf(p, 0, 0)).toBe(0);
    const allowed = new Set<number>(ramp);
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const [r, g, b, a] = p.get(x, y);
        if (a === 0) continue;
        const c = (r << 16) | (g << 8) | b;
        expect(allowed.has(c)).toBe(true);
      }
    }
  });

  test('ellipse is lit from upper-front: top-left pixels brighter than bottom-right', () => {
    const ramp = [0x000001, 0x000002, 0x000003, 0x000004, 0xffffff];
    const p = new Pix(30, 30).ellipse(15, 15, 12, 12, ramp, { dither: false });
    const top = p.get(12, 8)[2];
    const bottom = p.get(18, 22)[2];
    expect(top).toBeGreaterThan(bottom);
  });

  test('ellipse with dither disabled is deterministic and dither changes only band edges', () => {
    const a = new Pix(24, 24).ellipse(12, 12, 10, 10, RAMPS.gunmetal, { dither: false });
    const b = new Pix(24, 24).ellipse(12, 12, 10, 10, RAMPS.gunmetal, { dither: false });
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
    const d = new Pix(24, 24).ellipse(12, 12, 10, 10, RAMPS.gunmetal, { dither: true });
    let diff = 0;
    for (let i = 0; i < a.data.length; i++) if (a.data[i] !== d.data[i]) diff++;
    expect(diff).toBeGreaterThan(0);
    // dithering should be a small fraction of pixels
    expect(diff / (a.data.length / 4)).toBeLessThan(0.4);
  });

  test('capsule paints a tapered limb between its endpoints', () => {
    const p = new Pix(20, 20).capsule(4, 4, 15, 15, 3, 1.5, RAMPS.skin);
    expect(alphaOf(p, 4, 4)).toBe(255);
    expect(alphaOf(p, 15, 15)).toBe(255);
    expect(alphaOf(p, 17, 2)).toBe(0);
  });

  test('box has light top row, dark bottom row and dark back column', () => {
    const r = RAMPS.steel;
    const p = new Pix(8, 6).box(0, 0, 8, 6, r);
    expect(p.get(4, 0)).toEqual([(r[4] >> 16) & 255, (r[4] >> 8) & 255, r[4] & 255, 255]);
    const bottom = p.get(4, 5);
    expect(bottom.slice(0, 3)).toEqual([(r[0] >> 16) & 255, (r[0] >> 8) & 255, r[0] & 255]);
    const back = p.get(0, 3);
    expect(back.slice(0, 3)).toEqual([(r[1] >> 16) & 255, (r[1] >> 8) & 255, r[1] & 255]);
  });

  test('poly fills a triangle; default gradient runs light at top to dark at bottom', () => {
    const ramp = [0x000001, 0x000002, 0x000003, 0x000004, 0xffffff];
    const p = new Pix(12, 12).poly([[1, 1], [10, 1], [5, 10]], ramp);
    expect(alphaOf(p, 5, 2)).toBe(255);
    expect(alphaOf(p, 0, 10)).toBe(0);
    expect(p.get(5, 2)[2]).toBeGreaterThan(p.get(5, 8)[2]);
  });

  test('poly with shade uses one flat colour', () => {
    const ramp = [0x000001, 0x000002, 0x000003, 0x000004, 0xabcdef];
    const p = new Pix(10, 10).poly([[0, 0], [9, 0], [9, 9], [0, 9]], ramp, { shade: 4 });
    expect(p.get(2, 2)).toEqual([0xab, 0xcd, 0xef, 255]);
    expect(p.get(7, 7)).toEqual([0xab, 0xcd, 0xef, 255]);
  });

  test('bitmap draws palette characters and skips dots and spaces', () => {
    const p = new Pix(4, 2).bitmap(0, 0, ['A.B ', '.AAB'], { A: 0x111111, B: 0x222222 });
    expect(p.get(0, 0)).toEqual([0x11, 0x11, 0x11, 255]);
    expect(alphaOf(p, 1, 0)).toBe(0);
    expect(p.get(2, 0)).toEqual([0x22, 0x22, 0x22, 255]);
    expect(alphaOf(p, 3, 0)).toBe(0);
    expect(p.get(3, 1)).toEqual([0x22, 0x22, 0x22, 255]);
  });

  test('bitmap throws on a character missing from the palette', () => {
    expect(() => new Pix(2, 1).bitmap(0, 0, ['Z'], {})).toThrow();
  });
});

describe('post passes', () => {
  test('outline paints only transparent pixels 4-adjacent to opaque ones, once', () => {
    const p = new Pix(5, 5).rect(2, 2, 1, 1, 0xffffff).outline(0x010203);
    expect(p.get(2, 1)).toEqual([1, 2, 3, 255]);
    expect(p.get(1, 1)).toEqual([0, 0, 0, 0]); // diagonal not outlined
    expect(p.get(2, 3)).toEqual([1, 2, 3, 255]);
    expect(alphaOf(p, 2, 4)).toBe(0); // no chaining: two steps away stays clear
  });

  test('blit copies opaque pixels and respects flipX', () => {
    const src = new Pix(2, 1).px(0, 0, 0xff0000).px(1, 0, 0x00ff00);
    const dst = new Pix(4, 2).blit(src, 1, 0);
    expect(dst.get(1, 0)).toEqual([255, 0, 0, 255]);
    expect(dst.get(2, 0)).toEqual([0, 255, 0, 255]);
    const flipped = new Pix(4, 2).blit(src, 1, 0, { flipX: true });
    expect(flipped.get(1, 0)).toEqual([0, 255, 0, 255]);
    expect(flipped.get(2, 0)).toEqual([255, 0, 0, 255]);
  });

  test('clone is independent of the original', () => {
    const a = new Pix(2, 2).px(0, 0, 0xffffff);
    const b = a.clone().px(0, 0, 0x000000);
    expect(a.get(0, 0)[0]).toBe(255);
    expect(b.get(0, 0)[0]).toBe(0);
  });

  test('mapColors recolours opaque pixels only', () => {
    const p = new Pix(2, 1).px(0, 0, 0x010101).mapColors((c) => c + 0x0a0a0a);
    expect(p.get(0, 0)).toEqual([0x0b, 0x0b, 0x0b, 255]);
    expect(alphaOf(p, 1, 0)).toBe(0);
  });

  test('tint moves colour toward the target and keeps alpha', () => {
    const p = new Pix(1, 1).px(0, 0, 0x000000).tint(0xffffff, 1);
    expect(p.get(0, 0)).toEqual([255, 255, 255, 255]);
    const q = new Pix(1, 1).px(0, 0, 0x000000, 100).tint(0xffffff, 0.5);
    expect(q.get(0, 0)[3]).toBe(100);
  });

  test('noise only touches opaque pixels and only uses ramp colours', () => {
    const ramp = RAMPS.leaf;
    const p = new Pix(10, 10).rect(0, 0, 5, 10, 0x123456).noise(7, 1, ramp);
    const allowed = new Set<number>(ramp);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const [r, g, b, a] = p.get(x, y);
        if (x >= 5) {
          expect(a).toBe(0);
          continue;
        }
        expect(allowed.has((r << 16) | (g << 8) | b)).toBe(true);
      }
    }
  });
});

describe('rng and RAMPS', () => {
  test('rng is seeded and deterministic in [0,1)', () => {
    const a = rng(42);
    const b = rng(42);
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(rng(1)()).not.toBe(rng(2)());
  });

  test('every RAMP has five colours, dark to light by luminance', () => {
    for (const [name, ramp] of Object.entries(RAMPS)) {
      expect(ramp.length, name).toBe(5);
      const lum = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
      for (let i = 1; i < 5; i++) expect(lum(ramp[i]), name).toBeGreaterThan(lum(ramp[i - 1]));
    }
  });
});
