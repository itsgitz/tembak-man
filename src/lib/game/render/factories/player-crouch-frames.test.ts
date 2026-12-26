import { test, expect, describe } from 'bun:test';
import { Pix, PX_PER_UNIT } from '../pixel/pix.js';
import { HERO_IDS, type HeroId } from '../../heroes.js';
import {
  buildPlayerFrames,
  buildPlayerTorsoFrames,
  buildPlayerLegsFrames,
  CROUCH_GUN_DROP,
  FRAME_H,
  FRAME_W,
  MUZZLE_Y,
} from './player-frames.js';
import { CROUCH_MUZZLE_Y } from '../../entities/player.js';

/** First row with an opaque pixel, or -1. */
function topRow(p: Pix): number {
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y)[3] > 0) return y;
  return -1;
}
/** Last row with an opaque pixel, or -1. */
function bottomRow(p: Pix): number {
  for (let y = p.h - 1; y >= 0; y--) for (let x = 0; x < p.w; x++) if (p.get(x, y)[3] > 0) return y;
  return -1;
}

describe('crouch constants', () => {
  test('the crouch gun drop puts the muzzle at CROUCH_MUZZLE_Y (feet at the bottom row)', () => {
    expect(CROUCH_GUN_DROP).toBe(7);
    expect((FRAME_H - (MUZZLE_Y + CROUCH_GUN_DROP)) / PX_PER_UNIT).toBe(CROUCH_MUZZLE_Y);
  });
});

describe.each(HERO_IDS as readonly HeroId[])('crouch frames for %s', (hero: HeroId) => {
  test('every crouch frame is the 64x56 frame size', () => {
    const torso = buildPlayerTorsoFrames(hero);
    const legs = buildPlayerLegsFrames(hero);
    for (const f of [...torso.crouchIdle, ...torso.crouchShoot, ...legs.crouch]) {
      expect(f.w).toBe(FRAME_W);
      expect(f.h).toBe(FRAME_H);
    }
  });

  test('the crouch composites are the same size as the standing ones', () => {
    const frames = buildPlayerFrames(hero);
    const idle = frames.idle[0];
    for (const f of [...frames.crouchIdle, ...frames.crouchShoot]) {
      expect(f.w).toBe(idle.w);
      expect(f.h).toBe(idle.h);
    }
  });

  test('the crouch composite is at least 12 px shorter than idle (top of the head)', () => {
    const frames = buildPlayerFrames(hero);
    const standTop = topRow(frames.idle[0]);
    for (const f of frames.crouchIdle) expect(topRow(f) - standTop).toBeGreaterThanOrEqual(12);
  });

  test('the crouched magazine stays above the ground line (y 55)', () => {
    const torso = buildPlayerTorsoFrames(hero);
    for (const f of [...torso.crouchIdle, ...torso.crouchShoot]) expect(bottomRow(f)).toBeLessThanOrEqual(55);
  });
});
