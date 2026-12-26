import { test, expect } from 'bun:test';
import { heroFaceIcon, pauseIcon } from './icons.js';
import { HERO_IDS, DEFAULT_HERO } from '../game/heroes.js';
import { Pix } from '../game/render/pixel/pix.js';
import { integerFit, upscale } from './scale.js';
import { textWidth, glyphPix, glyphKeys, GLYPH_W, GLYPH_H } from './pixel-font.js';
import { logoGlyph, logoWidth, buildLogo, LOGO_W, LOGO_H } from './logo-font.js';
import { getTitleArt, ART_W, ART_H } from './title-art.js';

function bits(p: Pix): string {
  let s = '';
  for (let i = 3; i < p.data.length; i += 4) s += p.data[i] ? '#' : '.';
  return s;
}

test('integerFit picks the largest whole zoom that fits, never below 1', () => {
  expect(integerFit(1920, 1080, 480, 270)).toBe(4);
  expect(integerFit(1000, 800, 480, 270)).toBe(2);
  expect(integerFit(390, 844, 480, 270)).toBe(1);
  expect(integerFit(0, 0, 480, 270)).toBe(1);
});

test('upscale repeats each pixel as a k x k block', () => {
  const p = new Pix(2, 1).px(0, 0, 0xff0000).px(1, 0, 0x00ff00);
  const u = upscale(p, 3);
  expect(u.w).toBe(6);
  expect(u.h).toBe(3);
  expect(u.get(2, 2)).toEqual([255, 0, 0, 255]);
  expect(u.get(3, 0)).toEqual([0, 255, 0, 255]);
});

test('HUD font is 5x7 and every glyph has that size', () => {
  expect(GLYPH_W).toBe(5);
  expect(GLYPH_H).toBe(7);
  expect(textWidth('SCORE')).toBe(5 * 6 - 1);
  for (const k of glyphKeys()) {
    const g = glyphPix(k);
    expect([g.w, g.h]).toEqual([5, 7]);
  }
});

test('M, W, N, H, V, K, X draw as different 5x7 glyphs', () => {
  const set = ['M', 'W', 'N', 'H', 'V', 'K', 'X'].map((k) => bits(glyphPix(k)));
  expect(new Set(set).size).toBe(set.length);
});

test('logo M and W are different 9x11 masks with diagonals', () => {
  expect([LOGO_W, LOGO_H]).toEqual([9, 11]);
  const m = bits(logoGlyph('M'));
  const w = bits(logoGlyph('W'));
  expect(m).not.toBe(w);
  expect(bits(logoGlyph('H'))).not.toBe(m);
});

test('TEMBAKMAN logo has B, K, N glyphs distinct from each other and from the rest', () => {
  const set = ['B', 'K', 'N', 'M', 'W', 'H'].map((k) => bits(logoGlyph(k)));
  expect(new Set(set).size).toBe(set.length);
});

test('TEMBAKMAN logo line fills 60-72% of the 480 px frame at scale 3', () => {
  const share = (logoWidth('TEMBAKMAN') * 3 + 3 * 6) / ART_W;
  expect(share).toBeGreaterThan(0.6);
  expect(share).toBeLessThan(0.72);
  expect(buildLogo('TEMBAKMAN', 3).w).toBeGreaterThan(0);
});

test('title art is 480x270 and memoised (same object on repeat calls)', () => {
  const a = getTitleArt();
  expect([a.w, a.h]).toEqual([ART_W, ART_H]);
  expect(getTitleArt()).toBe(a);
});

test('every hero has a 12x12 face icon, and the three differ', () => {
  const faces = HERO_IDS.map((h) => heroFaceIcon(h));
  for (const f of faces) expect([f.w, f.h]).toEqual([12, 12]);
  const sigs = faces.map((f) => Buffer.from(f.data).toString('hex'));
  expect(new Set(sigs).size).toBe(HERO_IDS.length);
  expect(heroFaceIcon().data).toEqual(heroFaceIcon(DEFAULT_HERO).data);
});

test('pause icon is 11x10 px, two solid bars', () => {
  const p = pauseIcon();
  expect([p.w, p.h]).toEqual([11, 10]);
  expect(bits(p)).toContain('#');
  expect(bits(pauseIcon())).toBe(bits(p));
});
