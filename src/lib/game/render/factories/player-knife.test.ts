import { test, expect, describe } from 'bun:test';
import { buildPlayerTorsoFrames, buildPlayerFrames, FRAME_W, FRAME_H } from './player-frames.js';
import { KNIFE_FRAMES, drawKnifeArm, drawKnifeSmear } from './player-knife.js';
import { Pix } from '../pixel/pix.js';
import { HERO_IDS } from '../../heroes.js';
import { HERO_SKINS } from './heroes/index.js';

function alphaCount(p: Pix): number {
  let n = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 0) n++;
  return n;
}

function sameBytes(a: Pix, b: Pix): boolean {
  if (a.data.length !== b.data.length) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
}

describe('knife torso frames', () => {
  for (const hero of HERO_IDS) {
    test(`${hero}: 4 knife frames, each 64x56 and not empty`, () => {
      const frames = buildPlayerTorsoFrames(hero).knife;
      expect(KNIFE_FRAMES).toBe(4);
      expect(frames.length).toBe(4);
      for (const f of frames) {
        expect(f.w).toBe(FRAME_W);
        expect(f.h).toBe(FRAME_H);
        expect(alphaCount(f)).toBeGreaterThan(0);
      }
    });

    test(`${hero}: the knife frames all differ from each other`, () => {
      const frames = buildPlayerTorsoFrames(hero).knife;
      for (let i = 0; i < frames.length; i++) {
        for (let j = i + 1; j < frames.length; j++) {
          expect(sameBytes(frames[i], frames[j])).toBe(false);
        }
      }
    });
  }

  test('the knife anim is in the contact sheet composites', () => {
    const composites = buildPlayerFrames('caping');
    expect(composites.knife.length).toBe(4);
  });

  test('the arm and blade draw pixels on every frame', () => {
    for (let f = 0; f < KNIFE_FRAMES; f++) {
      const p = new Pix(FRAME_W, FRAME_H);
      drawKnifeArm(p, HERO_SKINS.caping, f);
      expect(alphaCount(p)).toBeGreaterThan(0);
    }
  });

  test('the smear is drawn only on the slash and hit frames', () => {
    const smearOnly = (f: number) => {
      const p = new Pix(FRAME_W, FRAME_H);
      drawKnifeSmear(p, f);
      return alphaCount(p);
    };
    expect(smearOnly(0)).toBe(0);
    expect(smearOnly(1)).toBeGreaterThan(0);
    expect(smearOnly(2)).toBeGreaterThan(0);
    expect(smearOnly(3)).toBe(0);
  });
});
