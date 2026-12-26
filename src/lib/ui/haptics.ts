import type { GameEvent } from '../game/events.js';

export const VIBRATION_STORAGE_KEY = 'tembakMan:vibration';
export const EXPLOSION_GAP_MS = 250;
export const TAP_CLICK_GUARD_MS = 600;

export type VibrateFn = (pattern: number | number[]) => boolean;

export interface HapticsOptions {
  vibrate: VibrateFn | null;
  now: () => number;
  enabled: boolean;
}

export interface Haptics {
  play(event: GameEvent): void;
  setEnabled(on: boolean): void;
  stop(): void;
}

interface Pattern {
  priority: number;
  values: number[];
  duration: number;
  explosion: boolean;
}

const pattern = (values: number[], priority: number, explosion = false): Pattern => ({
  priority,
  values,
  duration: values.reduce((sum, ms) => sum + ms, 0),
  explosion,
});

const BOSS = pattern([90, 50, 90, 50, 180], 3);
const HIT = pattern([70], 2);
const EXPLOSION = pattern([35], 1, true);
const ENABLE_SAMPLE = [35];

function patternFor(event: GameEvent): Pattern | null {
  if (event.type === 'player-hit') return HIT;
  if (event.type === 'explosion') return EXPLOSION;
  if (event.type === 'enemy-death' && event.kind === 'boss') return BOSS;
  return null;
}

export function createHaptics({ vibrate, now, enabled }: HapticsOptions): Haptics {
  let on = enabled;
  let playing: { priority: number; endsAt: number } | null = null;
  let lastExplosionAt: number | null = null;

  function call(values: number | number[]): boolean {
    if (!vibrate) return false;
    try {
      return vibrate(values) === true;
    } catch {
      return false;
    }
  }

  function cancel(): void {
    playing = null;
    if (!vibrate) return;
    try {
      vibrate(0);
    } catch {
      /* unsupported or blocked */
    }
  }

  return {
    play(event) {
      if (!on || !vibrate) return;
      const next = patternFor(event);
      if (!next) return;
      const t = now();
      if (playing && t >= playing.endsAt) playing = null;
      if (next.explosion && lastExplosionAt !== null && t - lastExplosionAt < EXPLOSION_GAP_MS) return;
      if (playing && next.priority <= playing.priority) return;
      if (!call(next.values)) return;
      playing = { priority: next.priority, endsAt: t + next.duration };
      if (next.explosion) lastExplosionAt = t;
    },
    setEnabled(next) {
      on = next;
      if (!on) {
        cancel();
        return;
      }
      call(ENABLE_SAMPLE);
    },
    stop() {
      cancel();
    },
  };
}

export interface VibrationStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readVibration(storage: VibrationStorage | undefined): boolean {
  try {
    return storage?.getItem(VIBRATION_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeVibration(storage: VibrationStorage | undefined, on: boolean): void {
  try {
    storage?.setItem(VIBRATION_STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* private mode or full quota: the choice lasts for this page only */
  }
}

export interface VibratingNavigator {
  vibrate?: unknown;
}

export function canVibrate(nav: VibratingNavigator | null | undefined, coarsePointer: boolean): boolean {
  return coarsePointer && typeof nav?.vibrate === 'function';
}

export interface TapClickGuard {
  markTouch(): void;
  shouldIgnoreClick(): boolean;
}

export function createTapClickGuard(now: () => number, windowMs = TAP_CLICK_GUARD_MS): TapClickGuard {
  let touchedAt: number | null = null;
  return {
    markTouch() {
      touchedAt = now();
    },
    shouldIgnoreClick() {
      if (touchedAt === null) return false;
      const elapsed = now() - touchedAt;
      if (elapsed < 0 || elapsed >= windowMs) {
        touchedAt = null;
        return false;
      }
      return true;
    },
  };
}
