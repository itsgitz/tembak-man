// Boss sheets, muzzle, fx glue and death sequence. Pure pixel code (no three, no DOM).
// Each kind's look lives in ./bosses/<kind>.ts (layer painters). This file assembles them.
// Frames are BOSS_FW x BOSS_FH px. Bottom-centre = group origin (ground line).

import { Pix, PX_PER_UNIT, RAMPS } from '../pixel/pix.js';
import { DEFAULT_BOSS, type TankBossKind } from '../../bosses.js';
import { BOSS_SKINS } from './bosses/index.js';
import {
  BOSS_FW,
  BOSS_FH,
  BOSS_FLASH_PX,
  BOSS_TURRET_PX,
  BOSS_MUZZLE_PX,
  BOSS_CANNON_PX,
} from './bosses/tank-space.js';

export { BOSS_FW, BOSS_FH, BOSS_FLASH_PX, BOSS_MUZZLE_PX, BOSS_TURRET_PX, BOSS_CANNON_PX, DEFAULT_BOSS };
export type { TankBossKind };

const OL = 0x120c14;


/** Adds 'h' hit-flash variants for every anim, plus 'dW'/'dD' death flicker frames from a dead source. */
function withVariants(base: Record<string, Pix[]>, dead: Pix): Record<string, Pix[]> {
  const out: Record<string, Pix[]> = {};
  for (const name of Object.keys(base)) {
    out[name] = base[name];
    out[name + 'h'] = base[name].map((f) => f.clone().tint(0xffffff, 0.85));
  }
  out.dW = [dead.clone().tint(0xffffff, 0.9)];
  out.dD = [darkenPix(dead)];
  return out;
}

function darkenPix(src: Pix): Pix {
  return src.clone().mapColors((c) => scaleColour(c, 0.45));
}

function scaleColour(c: number, f: number): number {
  const r = Math.round(((c >> 16) & 255) * f);
  const g = Math.round(((c >> 8) & 255) * f);
  const b = Math.round((c & 255) * f);
  return (r << 16) | (g << 8) | b;
}

/** Hull at two idle poses: the second drops the whole hull 1 px (engine shake or breath). */
function hullFrames(kind: TankBossKind, dmg: number): Pix[] {
  const base = BOSS_SKINS[kind].hull(dmg);
  const shaken = new Pix(BOSS_FW, BOSS_FH).blit(base, 0, 1);
  return [base, shaken];
}

/** Muzzle flash, 3 frames, and charge glow, 4 frames (shared by every kind). */
function muzzleFlashFrame(f: number): Pix {
  const p = new Pix(BOSS_FLASH_PX, BOSS_FLASH_PX);
  const star = (r1: number, r2: number, n: number, ramp: readonly number[], shade: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? r1 : r2;
      const a = (i * Math.PI) / n + 0.3;
      pts.push([20 + Math.cos(a) * r, 20 + Math.sin(a) * r]);
    }
    p.poly(pts, ramp, { shade });
  };
  if (f === 0) {
    star(11, 5, 6, RAMPS.fire, 3);
    p.ellipse(20, 20, 4, 4, RAMPS.fire);
  } else if (f === 1) {
    p.ellipse(20, 20, 15, 13, RAMPS.redGlow);
    star(17, 7, 8, RAMPS.fire, 2);
    star(11, 4, 8, RAMPS.fire, 4);
    p.ellipse(20, 20, 3, 3, [0xfff4a0]);
  } else {
    p.ellipse(21, 22, 12, 10, [OL, 0x1c1e34, 0x30344e, 0x4c5470, 0x7a8294]);
    p.ellipse(20, 20, 9, 8, RAMPS.redGlow);
    p.ellipse(20, 20, 4, 4, RAMPS.fire);
  }
  return p;
}

function muzzleChargeFrame(f: number): Pix {
  const p = new Pix(BOSS_FLASH_PX, BOSS_FLASH_PX);
  const r = [6, 8, 10, 8][f % 4];
  p.ellipse(20, 20, r, r, RAMPS.redGlow);
  p.ellipse(20, 20, r * 0.55, r * 0.55, RAMPS.fire);
  p.ellipse(20, 20, r * 0.25, r * 0.25, [0xfff4a0]);
  return p.outline(0x4a0a2a);
}

// ---- sheet builders (pure) ---------------------------------------------------

export function buildBossHullFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const d3 = hullFrames(kind, 3);
  return withVariants({ d1: hullFrames(kind, 1), d2: hullFrames(kind, 2), d3 }, d3[0]);
}

/** 'roll' is the moving cycle (4 steps). 'still' is the stopped pose, so legs and wheels rest when the boss stops. */
export function buildBossTrackFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const skin = BOSS_SKINS[kind];
  const frames = [0, 1, 2, 3].map((f) => skin.tracks(f));
  return withVariants({ roll: frames, still: [frames[0]] }, frames[0]);
}

export function buildBossTurretFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const skin = BOSS_SKINS[kind];
  const d3 = skin.turret(3);
  return withVariants({ d1: [skin.turret(1)], d2: [skin.turret(2)], d3: [d3] }, d3);
}

export function buildBossCannonFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const c = BOSS_SKINS[kind].cannon();
  return withVariants({ idle: [c] }, c);
}

export function buildBossMuzzleFrames(): Record<string, Pix[]> {
  return {
    flash: [0, 1, 2].map(muzzleFlashFrame),
    charge: [0, 1, 2, 3].map(muzzleChargeFrame),
  };
}

/** Eyes: 'eyes' and 'hot' for phases 1-2. 'broken' and 'brokenhot' are the phase 3 look (one eye destroyed). */
export function buildBossEyeFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const skin = BOSS_SKINS[kind];
  return {
    eyes: [skin.eyes(false, 0, false), skin.eyes(false, 1, false)],
    hot: [skin.eyes(true, 0, false), skin.eyes(true, 1, false)],
    broken: [skin.eyes(false, 0, true), skin.eyes(false, 1, true)],
    brokenhot: [skin.eyes(true, 0, true), skin.eyes(true, 1, true)],
  };
}

export function buildBossFxFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const skin = BOSS_SKINS[kind];
  return {
    f2: [0, 1, 2, 3].map((f) => skin.fx(2, f)),
    f3: [0, 1, 2, 3].map((f) => skin.fx(3, f)),
  };
}

/** All layers, keyed by layer name. Each value is a sheet ready for bakeSheet(). */
export function buildBossFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Record<string, Pix[]>> {
  return {
    hull: buildBossHullFrames(kind),
    tracks: buildBossTrackFrames(kind),
    turret: buildBossTurretFrames(kind),
    cannon: buildBossCannonFrames(kind),
    muzzle: buildBossMuzzleFrames(),
    eyes: buildBossEyeFrames(kind),
    fx: buildBossFxFrames(kind),
  };
}

/** Full assembled boss per phase for contact sheets. Anims: phase1..3, and phase1hit..phase3hit. */
export function buildBossCompositeFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  const out: Record<string, Pix[]> = {};
  for (let phase = 1; phase <= 3; phase++) {
    const frame = composeBoss(kind, phase);
    out[`phase${phase}`] = [frame];
    out[`phase${phase}hit`] = [frame.clone().tint(0xffffff, 0.85)];
  }
  return out;
}

function composeBoss(kind: TankBossKind, phase: number): Pix {
  const skin = BOSS_SKINS[kind];
  const dmg = phase;
  const p = new Pix(BOSS_FW, BOSS_FH);
  const layers: Pix[] = [
    hullFrames(kind, dmg)[0],
    skin.tracks(0),
    skin.turret(dmg),
    skin.cannon(),
    skin.eyes(false, 0, phase >= 3),
  ];
  if (phase >= 2) layers.push(skin.fx(phase >= 3 ? 3 : 2, 0));
  for (const layer of layers) p.blit(layer, 0, 0);
  return p;
}

// ---- death sequence (pure; shared with boss-mesh.ts dieBoss) ------------------

export const BOSS_DIE_MS = 1400;
export const BOSS_BLINK_MS = 250;

export interface BossDeathPose {
  /** World-unit offsets of the whole boss from its base position. */
  dx: number;
  dy: number;
  /** Turret pivot offset (world units) and tilt (radians, CCW). */
  turretX: number;
  turretY: number;
  turretRot: number;
  /** Scorched flicker variant for the body sprites. */
  alt: 'dW' | 'dD';
  visible: boolean;
}

export function bossDeathPose(t: number): BossDeathPose {
  const k = Math.min(1, t / BOSS_DIE_MS);
  const shake = 0.05 + (1 - k) * 0.08;
  const pop = Math.min(1, t / 300);
  const visible = t < BOSS_DIE_MS && (t < BOSS_DIE_MS - BOSS_BLINK_MS || Math.floor(t / 50) % 2 === 0);
  return {
    dx: Math.sin(t * 0.13) * shake + Math.sin(t * 0.37) * shake * 0.5,
    dy: -0.4 * k * k + Math.sin(t * 0.21) * 0.02,
    turretX: pop * 0.35,
    turretY: pop * 0.9,
    turretRot: pop * 0.3,
    alt: Math.floor(t / 90) & 1 ? 'dW' : 'dD',
    visible,
  };
}

/** Nearest-neighbour copy of src translated by (dx, dy) px and rotated about pivot (px). */
function transformLayer(src: Pix, pivotX: number, pivotY: number, rot: number, dx: number, dy: number): Pix {
  const out = new Pix(src.w, src.h);
  const c = Math.cos(-rot);
  const sn = Math.sin(-rot);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const ux = x + 0.5 - dx - pivotX;
      const uy = y + 0.5 - dy - pivotY;
      const sx = Math.floor(c * ux - sn * uy + pivotX);
      const sy = Math.floor(sn * ux + c * uy + pivotY);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const si = (sy * src.w + sx) * 4;
      if (src.data[si + 3] === 0) continue;
      const di = (y * out.w + x) * 4;
      out.data[di] = src.data[si];
      out.data[di + 1] = src.data[si + 1];
      out.data[di + 2] = src.data[si + 2];
      out.data[di + 3] = 255;
    }
  }
  return out;
}

const DEATH_STEPS_MS = [0, 150, 300, 500, 750, 1000, 1250, 1380];

function deathFrame(kind: TankBossKind, t: number): Pix {
  const pose = bossDeathPose(t);
  const out = new Pix(BOSS_FW, BOSS_FH);
  if (!pose.visible) return out;
  const flick = (src: Pix) => (pose.alt === 'dW' ? src.clone().tint(0xffffff, 0.45) : src.clone().mapColors((c) => scaleColour(c, 0.6)));
  const pivotX = BOSS_FW / 2;
  const pivotY = BOSS_FH - BOSS_TURRET_PX;
  const tx = pose.turretX * PX_PER_UNIT;
  const ty = -pose.turretY * PX_PER_UNIT;
  const skin = BOSS_SKINS[kind];
  const hull = flick(skin.hull(3));
  const tracks = flick(skin.tracks(0));
  const turret = transformLayer(flick(skin.turret(3)), pivotX, pivotY, -pose.turretRot, tx, ty);
  const cannon = transformLayer(flick(skin.cannon()), pivotX, pivotY, -pose.turretRot, tx, ty);
  const fx = skin.fx(3, Math.floor(t / 120));
  for (const layer of [hull, tracks, turret, cannon, fx]) out.blit(layer, 0, 0);
  // root offset (shake and sink), applied to the whole boss
  const shifted = new Pix(BOSS_FW, BOSS_FH).blit(out, Math.round(pose.dx * PX_PER_UNIT), Math.round(-pose.dy * PX_PER_UNIT));
  return shifted;
}

/** Death sequence, 8 steps across the 1.4 s die animation. Anim 'death'. */
export function buildBossDeathFrames(kind: TankBossKind = DEFAULT_BOSS): Record<string, Pix[]> {
  return { death: DEATH_STEPS_MS.map((t) => deathFrame(kind, t)) };
}
