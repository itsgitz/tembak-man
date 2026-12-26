import { test, expect, describe } from 'bun:test';
import { createActionMap, KeyboardAdapter, consumeEdges } from './input.js';

describe('down key', () => {
  test('ArrowDown and s / S hold down; keyup releases it', () => {
    const a = createActionMap();
    const k = new KeyboardAdapter(a);
    k.keydown('ArrowDown');
    expect(a.down).toBe(true);
    k.keyup('ArrowDown');
    expect(a.down).toBe(false);
    k.keydown('s');
    expect(a.down).toBe(true);
    k.keyup('s');
    k.keydown('S');
    expect(a.down).toBe(true);
    k.keyup('S');
    expect(a.down).toBe(false);
  });

  test('releaseHeld clears down', () => {
    const a = createActionMap();
    const k = new KeyboardAdapter(a);
    k.keydown('ArrowDown');
    k.releaseHeld();
    expect(a.down).toBe(false);
  });

  test('consumeEdges keeps a held down', () => {
    const a = createActionMap();
    a.down = true;
    consumeEdges(a);
    expect(a.down).toBe(true);
  });

  test('createActionMap starts with down off', () => {
    expect(createActionMap().down).toBe(false);
  });
});
