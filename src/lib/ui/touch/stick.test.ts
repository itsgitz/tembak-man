import { test, expect, describe } from 'bun:test';
import { digitize, toContent, trackFloating, NONE, type StickOut } from './stick.js';

const off: StickOut = { left: false, right: false, up: false };

describe('digitize', () => {
  test('pushing right, left and up gives the matching direction', () => {
    expect(digitize(0.9, 0, off)).toEqual({ left: false, right: true, up: false });
    expect(digitize(-0.9, 0, off)).toEqual({ left: true, right: false, up: false });
    expect(digitize(0, 0.9, off)).toEqual({ left: false, right: false, up: true });
  });

  test('up-right diagonal turns on right and up together', () => {
    expect(digitize(0.7, 0.7, off)).toEqual({ left: false, right: true, up: true });
    expect(digitize(-0.7, 0.7, off)).toEqual({ left: true, right: false, up: true });
  });

  test('inside the dead zone everything is off', () => {
    expect(digitize(0.15, 0.15, { left: false, right: true, up: true })).toEqual(NONE);
    expect(digitize(0, 0, off)).toEqual(NONE);
  });

  test('x threshold 0.30 without history', () => {
    expect(digitize(0.29, 0, off).right).toBe(false);
    expect(digitize(0.31, 0, off).right).toBe(true);
  });

  test('up threshold 0.50 without history', () => {
    expect(digitize(0, 0.49, off).up).toBe(false);
    expect(digitize(0, 0.51, off).up).toBe(true);
  });

  test('x hysteresis: a held right stays on down to 0.22, and releases below it', () => {
    const held = { left: false, right: true, up: false };
    expect(digitize(0.25, 0.0, held).right).toBe(true);
    expect(digitize(0.25, 0.0, off).right).toBe(false);
    // 0.23 is still outside the dead zone (magnitude 0.23 >= 0.22) and still above 0.22
    expect(digitize(0.23, 0.0, held).right).toBe(true);
    // 0.21 is inside the dead zone, so the whole stick reads centred
    expect(digitize(0.21, 0.0, held)).toEqual(NONE);
  });

  test('y hysteresis: a held up stays on down to 0.42, and releases below it', () => {
    const held = { left: false, right: false, up: true };
    expect(digitize(0.0, 0.45, held).up).toBe(true);
    expect(digitize(0.0, 0.45, off).up).toBe(false);
    expect(digitize(0.0, 0.40, held).up).toBe(false);
  });

  test('a direct flip from right to left switches in one step', () => {
    const out = digitize(-0.6, 0, { left: false, right: true, up: false });
    expect(out).toEqual({ left: true, right: false, up: false });
  });

  test('pushing down never turns up on', () => {
    expect(digitize(0.0, -0.9, off).up).toBe(false);
    expect(digitize(0.4, -0.9, off)).toEqual({ left: false, right: true, up: false });
  });

  test('left and right are never both on', () => {
    for (const x of [-1, -0.5, -0.3, 0.3, 0.5, 1]) {
      const o = digitize(x, 0, { left: true, right: true, up: false });
      expect(o.left && o.right).toBe(false);
    }
  });
});

describe('toContent', () => {
  test('landscape: identity', () => {
    expect(toContent(120, 45, false, 844)).toEqual({ x: 120, y: 45 });
  });

  test('touch portrait: content x is the physical y, content y counts from the physical right edge', () => {
    expect(toContent(0, 0, true, 390)).toEqual({ x: 0, y: 390 });
    expect(toContent(390, 0, true, 390)).toEqual({ x: 0, y: 0 });
    expect(toContent(100, 300, true, 390)).toEqual({ x: 300, y: 290 });
  });
});

describe('trackFloating', () => {
  test('inside the radius the base stays and the offset is point minus base', () => {
    const r = trackFloating({ x: 100, y: 100 }, { x: 120, y: 90 }, 50);
    expect(r.base).toEqual({ x: 100, y: 100 });
    expect(r.offset).toEqual({ x: 20, y: -10 });
  });

  test('zero offset when the thumb is on the base', () => {
    const r = trackFloating({ x: 40, y: 60 }, { x: 40, y: 60 }, 50);
    expect(r.base).toEqual({ x: 40, y: 60 });
    expect(r.offset).toEqual({ x: 0, y: 0 });
  });

  test('beyond the radius the base trails the thumb at exactly the radius', () => {
    const r = trackFloating({ x: 0, y: 0 }, { x: 80, y: 0 }, 50);
    expect(r.base.x).toBeCloseTo(30, 9);
    expect(r.base.y).toBeCloseTo(0, 9);
    expect(r.offset.x).toBeCloseTo(50, 9);
    expect(r.offset.y).toBeCloseTo(0, 9);
  });

  test('the offset is clamped to the radius on a diagonal', () => {
    const r = trackFloating({ x: 0, y: 0 }, { x: 30, y: 40 }, 10);
    expect(Math.hypot(r.offset.x, r.offset.y)).toBeCloseTo(10, 9);
    expect(r.offset.x / r.offset.y).toBeCloseTo(30 / 40, 9);
  });
});
