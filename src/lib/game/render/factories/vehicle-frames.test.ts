import { test, expect, describe } from 'bun:test';
import {
  VEHICLE_FRAME_W,
  VEHICLE_FRAME_H,
  VEHICLE_HEAD_DX,
  buildVehicleTrackFrames,
  buildVehicleHullFrames,
  buildVehicleShellFrames,
  buildVehicleHeadFrames,
  buildVehicleFxFrames,
  buildVehicleFlashFrames,
  buildVehicleArrowFrames,
  buildVehicleCompositeFrames,
  buildVehicleShowcaseFrames,
} from './vehicle-frames.js';

function expectFrames(frames: Record<string, any[]>, w: number, h: number): void {
  for (const [name, list] of Object.entries(frames)) {
    expect(list.length, name).toBeGreaterThan(0);
    for (const f of list) {
      expect(f.w, name).toBe(w);
      expect(f.h, name).toBe(h);
    }
  }
}

function differs(a: any, b: any): boolean {
  return Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) !== 0;
}

describe('vehicle frames (KURA)', () => {
  test('all layers use the shared tank frame size and have hit variants where needed', () => {
    expectFrames(buildVehicleTrackFrames(), VEHICLE_FRAME_W, VEHICLE_FRAME_H);
    expectFrames(buildVehicleHullFrames(), VEHICLE_FRAME_W, VEHICLE_FRAME_H);
    expectFrames(buildVehicleShellFrames(), VEHICLE_FRAME_W, VEHICLE_FRAME_H);
    expectFrames(buildVehicleHeadFrames(), VEHICLE_FRAME_W, VEHICLE_FRAME_H);
    expectFrames(buildVehicleFxFrames(), VEHICLE_FRAME_W, VEHICLE_FRAME_H);
    expect(buildVehicleFlashFrames().flash.length).toBe(3);
    expect(buildVehicleArrowFrames().arrow.length).toBe(1);
    const tracks = buildVehicleTrackFrames();
    expect(tracks.roll.length).toBe(4);
    expect(tracks.rollh.length).toBe(4);
  });

  test('damage states differ from the intact tank, and aim-up differs from forward', () => {
    const hull = buildVehicleHullFrames();
    expect(differs(hull.ok[0], hull.dmg[0])).toBe(true);
    expect(differs(hull.dmg[0], hull.crit[0])).toBe(true);
    const shell = buildVehicleShellFrames();
    expect(differs(shell.ok[0], shell.dmg[0])).toBe(true);
    expect(differs(shell.dmg[0], shell.crit[0])).toBe(true);
    const head = buildVehicleHeadFrames();
    expect(differs(head.forward[0], head.up[0])).toBe(true);
    expect(differs(head.forward[0], head.forwardh[0])).toBe(true);
  });

  test('hero head sits left of the tank centre on the hatch', () => {
    expect(VEHICLE_HEAD_DX).toBeLessThan(0);
    expect(VEHICLE_HEAD_DX).toBeGreaterThan(-1);
  });

  test('composite and showcase sheets compose every state', () => {
    const comp = buildVehicleCompositeFrames();
    for (const key of ['empty', 'hp8', 'hp5', 'hp2', 'aimUp', 'flashMG', 'flashCannon']) {
      expect(comp[key]?.length).toBe(1);
    }
    const lineup = buildVehicleShowcaseFrames().lineup[0];
    expect(lineup.w).toBeGreaterThan(300);
    expect(lineup.h).toBeGreaterThan(60);
  });
});
