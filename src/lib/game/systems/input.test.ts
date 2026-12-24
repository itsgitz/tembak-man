import { test, expect, describe } from 'bun:test';
import { createActionMap, KeyboardAdapter, consumeEdges, TouchAdapter } from './input.js';

describe('createActionMap', () => {
  test('all flags false by default', () => {
    const a = createActionMap();
    expect(a.left).toBe(false);
    expect(a.right).toBe(false);
    expect(a.jump).toBe(false);
    expect(a.shoot).toBe(false);
    expect(a.grenade).toBe(false);
  });
});

describe('KeyboardAdapter', () => {
  test('ArrowLeft sets left', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('ArrowLeft');
    expect(a.left).toBe(true);
    kb.keyup('ArrowLeft');
    expect(a.left).toBe(false);
  });

  test('a key sets left', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('a');
    expect(a.left).toBe(true);
  });

  test('ArrowRight / d sets right', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('ArrowRight');
    expect(a.right).toBe(true);
    kb.keydown('d');
    expect(a.right).toBe(true);
  });

  test('Space sets jump edge', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown(' ');
    expect(a.jump).toBe(true);
  });

  test('ArrowUp / w hold up (aim), they do not jump', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('ArrowUp');
    expect(a.up).toBe(true);
    expect(a.jump).toBe(false);
    kb.keyup('ArrowUp');
    expect(a.up).toBe(false);
    const a2 = createActionMap();
    const kb2 = new KeyboardAdapter(a2);
    kb2.keydown('w');
    expect(a2.up).toBe(true);
    expect(a2.jump).toBe(false);
    kb2.keyup('w');
    expect(a2.up).toBe(false);
  });

  test('up is held until released', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('w');
    consumeEdges(a);
    consumeEdges(a);
    expect(a.up).toBe(true);
    kb.keyup('w');
    expect(a.up).toBe(false);
  });

  test('up survives consumeEdges (held, not an edge)', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('ArrowUp');
    consumeEdges(a);
    expect(a.up).toBe(true);
  });

  test('Space jumps (edge) and does not aim', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown(' ');
    expect(a.jump).toBe(true);
    expect(a.up).toBe(false);
  });

  test('uppercase and Shift/Caps Lock keys match', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('A');
    expect(a.left).toBe(true);
    kb.keyup('A');
    expect(a.left).toBe(false);
    kb.keydown('W');
    expect(a.up).toBe(true);
    kb.keyup('W');
    expect(a.up).toBe(false);
    kb.keydown('Z');
    expect(a.shoot).toBe(true);
    kb.keyup('Z');
    expect(a.shoot).toBe(false);
    kb.keydown('C');
    expect(a.grenade).toBe(true);
  });

  test('releaseHeld clears held actions (window blur)', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('ArrowRight');
    kb.keydown('w');
    kb.keydown('z');
    kb.releaseHeld();
    expect(a.right).toBe(false);
    expect(a.up).toBe(false);
    expect(a.shoot).toBe(false);
  });

  test('attach releases held keys on blur', () => {
    const target = new EventTarget();
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    const detach = kb.attach(target);
    target.dispatchEvent(Object.assign(new Event('keydown'), { key: 'w' }));
    expect(a.up).toBe(true);
    target.dispatchEvent(new Event('blur'));
    expect(a.up).toBe(false);
    detach();
  });

  test('touch adapter holds up', () => {
    const a = createActionMap();
    const t = new TouchAdapter(a);
    t.press('up');
    consumeEdges(a);
    expect(a.up).toBe(true);
    t.release('up');
    expect(a.up).toBe(false);
  });

  test('z / x sets shoot (held)', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('z');
    expect(a.shoot).toBe(true);
    kb.keyup('z');
    expect(a.shoot).toBe(false);
    kb.keydown('x');
    expect(a.shoot).toBe(true);
  });

  test('c sets grenade edge', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('c');
    expect(a.grenade).toBe(true);
  });
});

describe('edge semantics', () => {
  test('jump true for 1 tick then reset', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown(' ');
    expect(a.jump).toBe(true);
    consumeEdges(a); // called at end of each tick
    expect(a.jump).toBe(false);
  });

  test('grenade true for 1 tick then reset', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('c');
    expect(a.grenade).toBe(true);
    consumeEdges(a);
    expect(a.grenade).toBe(false);
  });

  test('shoot held across ticks', () => {
    const a = createActionMap();
    const kb = new KeyboardAdapter(a);
    kb.keydown('z');
    consumeEdges(a);
    expect(a.shoot).toBe(true); // still held
    consumeEdges(a);
    expect(a.shoot).toBe(true);
    kb.keyup('z');
    expect(a.shoot).toBe(false);
  });
});
