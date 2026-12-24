import { Pix } from '../game/render/pixel/pix.js';

// Integer scaling for pixel art on screen. Presentation only, no DOM.

/**
 * Largest whole-number zoom that fits a w x h image inside a viewport.
 * Never returns less than 1: on a viewport smaller than the image the caller crops.
 */
export function integerFit(viewW: number, viewH: number, w: number, h: number): number {
  if (w <= 0 || h <= 0) return 1;
  return Math.max(1, Math.floor(Math.min(viewW / w, viewH / h)));
}

/** Nearest-neighbour upscale by an integer factor. Returns a new Pix. */
export function upscale(src: Pix, k: number): Pix {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`scale must be a positive integer, got ${k}`);
  const out = new Pix(src.w * k, src.h * k);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const si = ((Math.floor(y / k) * src.w) + Math.floor(x / k)) * 4;
      const di = (y * out.w + x) * 4;
      out.data[di] = src.data[si];
      out.data[di + 1] = src.data[si + 1];
      out.data[di + 2] = src.data[si + 2];
      out.data[di + 3] = src.data[si + 3];
    }
  }
  return out;
}

/** Horizontal mirror. Returns a new Pix. */
export function flipped(src: Pix): Pix {
  return new Pix(src.w, src.h).blit(src, 0, 0, { flipX: true });
}
