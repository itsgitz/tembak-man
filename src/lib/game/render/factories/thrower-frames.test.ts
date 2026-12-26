import { test, expect, describe } from 'bun:test';
import { createHash } from 'node:crypto';
import type { Pix } from '../pixel/pix.js';
import { buildThrowerFrames } from './thrower-frames.js';
import { buildSoldierFrames } from './soldier-frames.js';
import { buildEnemyGrenadeFrames } from './enemy-grenade-mesh.js';

function hashOf(p: Pix): string {
  return createHash('sha256').update(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength)).digest('hex');
}

describe('thrower frames', () => {
  const frames = buildThrowerFrames();

  test('has the anims the mesh needs, with the planned frame counts', () => {
    expect(Object.keys(frames)).toEqual(['idle', 'windup', 'throw', 'die', 'hit']);
    expect(frames.idle).toHaveLength(4);
    expect(frames.windup).toHaveLength(3);
    expect(frames.throw).toHaveLength(2);
    expect(frames.die).toHaveLength(7);
    expect(frames.hit).toHaveLength(1);
  });

  test('every frame is 80x52, the soldier frame size', () => {
    for (const list of Object.values(frames)) {
      for (const p of list) {
        expect(p.w).toBe(80);
        expect(p.h).toBe(52);
      }
    }
  });

  test('frames within each one-shot anim differ from each other', () => {
    // idle loops on a breath cycle (frames 1 and 3 match on purpose), so it is not in this list
    // die: the last two frames hold the ground pose on purpose, so only the fall (0..4) must differ
    const fall = frames.die.slice(0, 5);
    for (const [name, list] of [['windup', frames.windup], ['throw', frames.throw], ['die fall', fall]] as const) {
      const hashes = new Set(list.map(hashOf));
      expect(hashes.size, name).toBe(list.length);
    }
  });

  test('the wind-up and the throw poses are not the idle pose', () => {
    const idle = new Set(frames.idle.map(hashOf));
    for (const p of [...frames.windup, ...frames.throw]) expect(idle.has(hashOf(p))).toBe(false);
  });

  test('the grenadier is not the rifle soldier (its idle frame differs)', () => {
    const soldier = buildSoldierFrames();
    expect(hashOf(frames.idle[0])).not.toBe(hashOf(soldier.idle[0]));
  });
});

describe('soldier frames are unchanged by the thrower work', () => {
  test('buildSoldierFrames still hashes to the value recorded before the change', () => {
    const frames = buildSoldierFrames();
    const h = createHash('sha256');
    for (const k of Object.keys(frames)) for (const p of frames[k]) h.update(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength));
    expect(h.digest('hex')).toBe('7b1f845c8455b174cc93699a8d4892f050c8485eabc2865b52add5273aef48b6');
  });
});

describe('enemy grenade frames', () => {
  test('two frames (light on and off), 12x12, different from each other', () => {
    const f = buildEnemyGrenadeFrames().idle;
    expect(f).toHaveLength(2);
    expect(f[0].w).toBe(12);
    expect(f[0].h).toBe(12);
    expect(hashOf(f[0])).not.toBe(hashOf(f[1]));
  });
});
