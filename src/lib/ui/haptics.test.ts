import { test, expect, describe } from 'bun:test';
import type { GameEvent } from '../game/events.js';
import {
  createHaptics,
  canVibrate,
  readVibration,
  writeVibration,
  createTapClickGuard,
  VIBRATION_STORAGE_KEY,
  type VibrateFn,
} from './haptics.js';

const HIT: GameEvent = { type: 'player-hit' };
const EXPLOSION: GameEvent = { type: 'explosion', x: 1, y: 2 };
const BOSS: GameEvent = { type: 'enemy-death', x: 1, y: 2, kind: 'boss' };

function setup(opts: { vibrate?: VibrateFn | null; enabled?: boolean } = {}) {
  let t = 0;
  const calls: (number | number[])[] = [];
  const vibrate = opts.vibrate === undefined
    ? (p: number | number[]) => {
        calls.push(Array.isArray(p) ? [...p] : p);
        return true;
      }
    : opts.vibrate;
  const haptics = createHaptics({
    vibrate,
    now: () => t,
    enabled: opts.enabled ?? true,
  });
  return {
    haptics,
    calls,
    advance(ms: number) {
      t += ms;
    },
  };
}

describe('haptics patterns', () => {
  test('hero hit, explosion and boss defeat play three different patterns', () => {
    const h = setup();
    h.haptics.play(HIT);
    expect(h.calls).toEqual([[70]]);
    h.advance(100);
    h.haptics.play(EXPLOSION);
    expect(h.calls[1]).toEqual([35]);
    h.advance(300);
    h.haptics.play(BOSS);
    expect(h.calls[2]).toEqual([90, 50, 90, 50, 180]);
    const signatures = h.calls.map((p) => JSON.stringify(p));
    expect(new Set(signatures).size).toBe(3);
  });

  test('other events never vibrate, including normal enemy deaths', () => {
    const h = setup();
    const quiet: GameEvent[] = [
      { type: 'shoot', x: 0, y: 0 },
      { type: 'jump' },
      { type: 'pickup', x: 0, y: 0 },
      { type: 'enemy-death', x: 0, y: 0, kind: 'soldier' },
      { type: 'enemy-death', x: 0, y: 0 },
      { type: 'boss-phase', phase: 2 },
      { type: 'shield-hit', x: 0, y: 0 },
      { type: 'stage-clear' },
      { type: 'game-over' },
    ];
    for (const e of quiet) h.haptics.play(e);
    expect(h.calls).toEqual([]);
  });
});

describe('haptics priorities', () => {
  test('while a pattern plays, lower and equal events are ignored', () => {
    const h = setup();
    h.haptics.play(HIT);
    h.advance(10);
    h.haptics.play(HIT);
    h.haptics.play(EXPLOSION);
    expect(h.calls).toEqual([[70]]);
  });

  test('a higher priority event replaces the running pattern', () => {
    const h = setup();
    h.haptics.play(EXPLOSION);
    h.advance(10);
    h.haptics.play(HIT);
    expect(h.calls).toEqual([[35], [70]]);
    h.advance(10);
    h.haptics.play(BOSS);
    expect(h.calls).toEqual([[35], [70], [90, 50, 90, 50, 180]]);
    h.advance(10);
    h.haptics.play(HIT);
    h.haptics.play(EXPLOSION);
    expect(h.calls.length).toBe(3);
  });

  test('the same event plays again after its pattern ends', () => {
    const h = setup();
    h.haptics.play(HIT);
    h.advance(69);
    h.haptics.play(HIT);
    expect(h.calls.length).toBe(1);
    h.advance(1);
    h.haptics.play(HIT);
    expect(h.calls.length).toBe(2);
  });
});

describe('haptics rate limit', () => {
  test('a second explosion waits 250 ms after the first explosion starts', () => {
    const h = setup();
    h.haptics.play(EXPLOSION);
    h.advance(100);
    h.haptics.play(EXPLOSION);
    h.advance(149);
    h.haptics.play(EXPLOSION);
    expect(h.calls).toEqual([[35]]);
    h.advance(1);
    h.haptics.play(EXPLOSION);
    expect(h.calls).toEqual([[35], [35]]);
  });

  test('a blocked explosion does not move the rate limit', () => {
    const h = setup();
    h.haptics.play(EXPLOSION);
    h.advance(200);
    h.haptics.play(EXPLOSION);
    h.advance(50);
    h.haptics.play(EXPLOSION);
    expect(h.calls.length).toBe(2);
  });
});

describe('haptics enable, stop and failures', () => {
  test('disabled does nothing until enabled, and enabling plays the short sample', () => {
    const h = setup({ enabled: false });
    h.haptics.play(HIT);
    expect(h.calls).toEqual([]);
    h.haptics.setEnabled(true);
    expect(h.calls).toEqual([[35]]);
    h.haptics.play(HIT);
    expect(h.calls[1]).toEqual([70]);
  });

  test('setEnabled(false) and stop send 0 and clear the running pattern', () => {
    const h = setup();
    h.haptics.play(BOSS);
    h.haptics.stop();
    expect(h.calls[h.calls.length - 1]).toBe(0);
    h.haptics.play(HIT);
    expect(h.calls[h.calls.length - 1]).toEqual([70]);
    h.haptics.setEnabled(false);
    expect(h.calls[h.calls.length - 1]).toBe(0);
    h.haptics.play(BOSS);
    expect(h.calls[h.calls.length - 1]).toBe(0);
  });

  test('unsupported vibrate does nothing and never throws', () => {
    const h = setup({ vibrate: null });
    expect(() => {
      h.haptics.play(HIT);
      h.haptics.stop();
      h.haptics.setEnabled(false);
      h.haptics.setEnabled(true);
    }).not.toThrow();
  });

  test('a throwing vibrate never throws outward', () => {
    const h = setup({
      vibrate: () => {
        throw new Error('blocked');
      },
    });
    expect(() => {
      h.haptics.play(HIT);
      h.haptics.play(BOSS);
      h.haptics.stop();
      h.haptics.setEnabled(false);
      h.haptics.setEnabled(true);
    }).not.toThrow();
  });

  test('a false-returning vibrate is not treated as a started pattern', () => {
    let attempts = 0;
    const h = setup({
      vibrate: () => {
        attempts++;
        return attempts > 1;
      },
    });
    h.haptics.play(EXPLOSION);
    h.advance(10);
    h.haptics.play(EXPLOSION);
    expect(attempts).toBe(2);
  });
});

describe('vibration storage and support', () => {
  test('readVibration defaults to true and reads 1/0', () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    expect(readVibration(store)).toBe(true);
    map.set(VIBRATION_STORAGE_KEY, '0');
    expect(readVibration(store)).toBe(false);
    map.set(VIBRATION_STORAGE_KEY, '1');
    expect(readVibration(store)).toBe(true);
    expect(readVibration(undefined)).toBe(true);
  });

  test('writeVibration saves the switch under its own key', () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    writeVibration(store, false);
    expect(map.get(VIBRATION_STORAGE_KEY)).toBe('0');
    expect(readVibration(store)).toBe(false);
    writeVibration(store, true);
    expect(map.get(VIBRATION_STORAGE_KEY)).toBe('1');
    expect(readVibration(store)).toBe(true);
  });

  test('a throwing store is ignored', () => {
    const bad = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readVibration(bad)).toBe(true);
    expect(() => writeVibration(bad, false)).not.toThrow();
  });

  test('canVibrate requires both a coarse pointer and vibrate()', () => {
    const nav = { vibrate: () => true };
    expect(canVibrate(nav, true)).toBe(true);
    expect(canVibrate(nav, false)).toBe(false);
    expect(canVibrate({}, true)).toBe(false);
    expect(canVibrate({ vibrate: true }, true)).toBe(false);
    expect(canVibrate(null, true)).toBe(false);
    expect(canVibrate(undefined, true)).toBe(false);
  });
});

describe('tap click guard', () => {
  test('mouse and keyboard clicks work when no touch pointerup ran', () => {
    const guard = createTapClickGuard(() => 0);
    expect(guard.shouldIgnoreClick()).toBe(false);
  });

  test('a click within 600 ms of a handled touch pointerup is ignored', () => {
    let t = 1000;
    const guard = createTapClickGuard(() => t);
    guard.markTouch();
    expect(guard.shouldIgnoreClick()).toBe(true);
    t = 1300;
    expect(guard.shouldIgnoreClick()).toBe(true);
    t = 1599;
    expect(guard.shouldIgnoreClick()).toBe(true);
    t = 1600;
    expect(guard.shouldIgnoreClick()).toBe(false);
  });

  test('a later touch pointerup restarts the 600 ms window', () => {
    let t = 0;
    const guard = createTapClickGuard(() => t);
    guard.markTouch();
    t = 400;
    guard.markTouch();
    t = 999;
    expect(guard.shouldIgnoreClick()).toBe(true);
    t = 1000;
    expect(guard.shouldIgnoreClick()).toBe(false);
  });
});
