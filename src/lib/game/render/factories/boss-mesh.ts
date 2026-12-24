import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, PX_PER_UNIT, type SpriteMesh } from '../pixel/sprite.js';
import type { Pix } from '../pixel/pix.js';
import {
  BOSS_MUZZLE_PX,
  BOSS_TURRET_PX,
  BOSS_DIE_MS,
  bossDeathPose,
  buildBossCannonFrames,
  buildBossEyeFrames,
  buildBossFxFrames,
  buildBossHullFrames,
  buildBossMuzzleFrames,
  buildBossTrackFrames,
  buildBossTurretFrames,
} from './boss-frames.js';

// Pixel-art war tank. Presentation only (render/). Hitbox 4x3 units; the art is larger on purpose.
// Group origin = hitbox bottom-centre = ground line. Sprites are authored facing RIGHT; root.scale.x flips.

const DIE_MS = BOSS_DIE_MS;
const MS_PER_HULL_FRAME = 110;
const BELT_PX_PER_UNIT = PX_PER_UNIT; // belt travel: 1 world unit = 16 px of track scroll

// damage index 0..2 by phase 1..3
const HULL_ANIM = ['d1', 'd2', 'd3'] as const;
const HULL_HIT = ['d1h', 'd2h', 'd3h'] as const;

type SheetBuild = () => Record<string, Pix[]>;

function bodySprite(key: string, build: SheetBuild, order: number): SpriteMesh {
  const s = createSprite(bakeSheet(key, build));
  s.renderOrder = bandOrder(RENDER_BAND.boss, order);
  return s;
}

function animateBoss(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  root.scale.x = state.facingRight ? 1 : -1;

  const phase = state.phase ?? 1;
  const di = phase <= 1 ? 0 : phase === 2 ? 1 : 2;
  const hit = (state.hitFlash ?? 0) > 0;

  // hull: idle engine vibration (2 frames)
  (parts.hull as SpriteMesh).setFrame(hit ? HULL_HIT[di] : HULL_ANIM[di], Math.floor(state.tMs / MS_PER_HULL_FRAME));

  // tracks: scroll with the belt speed; sign of vx gives direction
  local.trackPx = (local.trackPx ?? 0) + (state.vx * BELT_PX_PER_UNIT * dt) / 1000;
  (parts.tracks as SpriteMesh).setFrame(hit ? 'rollh' : 'roll', Math.floor(local.trackPx));

  (parts.turret as SpriteMesh).setFrame(hit ? HULL_HIT[di] : HULL_ANIM[di], 0);
  (parts.cannon as SpriteMesh).setFrame(hit ? 'idleh' : 'idle', 0);

  // cannon recoil on each shot
  const flashing = (state.muzzleFlash ?? 0) > 0;
  if (flashing && !local.recoilFired) {
    local.recoilAmt = 0.25;
    local.recoilFired = 1;
  }
  if (!flashing) local.recoilFired = 0;
  if ((local.recoilAmt ?? 0) > 0) local.recoilAmt = Math.max(0, local.recoilAmt - dt * 0.0009);
  parts.cannonPivot.position.x = -(local.recoilAmt ?? 0);

  // muzzle: flash on shot, pulsing red charge on telegraph
  const muzzle = parts.muzzle as SpriteMesh;
  if (flashing) {
    local.flashT = (local.flashT ?? 0) + dt;
    muzzle.visible = true;
    muzzle.setFrame('flash', Math.min(2, Math.floor(local.flashT / 45)));
  } else {
    local.flashT = 0;
    muzzle.visible = !!state.telegraph;
    if (state.telegraph) muzzle.setFrame('charge', Math.floor(state.tMs / 90));
  }

  // eyes: steady glow, brighter while charging
  (parts.eyes as SpriteMesh).setFrame(state.telegraph ? 'hot' : 'eyes', Math.floor(state.tMs / 220));

  // damage smoke and flames from phase 2
  const fx = parts.fx as SpriteMesh;
  fx.visible = phase >= 2;
  if (phase >= 2) fx.setFrame(phase >= 3 ? 'f3' : 'f2', Math.floor(state.tMs / 120));
}

function dieBoss(
  root: THREE.Object3D,
  parts: AnimatedParts,
  elapsed: number,
  local: AnimLocal,
): void {
  if (!local.dieInit) {
    local.dieInit = 1;
    local.baseX = root.position.x;
    local.baseY = root.position.y;
  }
  const pose = bossDeathPose(elapsed);
  root.position.x = (local.baseX ?? 0) + pose.dx;
  root.position.y = (local.baseY ?? 0) + pose.dy;

  const alt = pose.alt;
  (parts.hull as SpriteMesh).setFrame(alt, 0);
  (parts.tracks as SpriteMesh).setFrame(alt, 0);
  (parts.turret as SpriteMesh).setFrame(alt, 0);
  (parts.cannon as SpriteMesh).setFrame(alt, 0);

  parts.turretPivot.position.set(pose.turretX, BOSS_TURRET_PX / PX_PER_UNIT + pose.turretY, 0);
  parts.turretPivot.rotation.z = pose.turretRot;

  parts.muzzle.visible = false;
  parts.eyes.visible = false;
  (parts.fx as SpriteMesh).setFrame('f3', Math.floor(elapsed / 120));
  root.visible = pose.visible;
}

// Local x is centred on the hitbox (boss w = 4): the group origin is at hitbox bottom-centre.
export function createBossMesh(_phase = 1): THREE.Group {
  const group = new THREE.Group();

  const hull = bodySprite('boss-hull', buildBossHullFrames, 1);
  const tracks = bodySprite('boss-tracks', buildBossTrackFrames, 2);

  // turret pivot at turret centre; turret and cannon sprites offset so the pivot is the tank's ground-zero frame
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, BOSS_TURRET_PX / PX_PER_UNIT, 0);
  const turret = bodySprite('boss-turret', buildBossTurretFrames, 3);
  turret.position.set(0, -BOSS_TURRET_PX / PX_PER_UNIT, 0);

  // main cannon pivots for recoil; its origin is the ground line again
  const cannonPivot = new THREE.Group();
  cannonPivot.position.set(0, -BOSS_TURRET_PX / PX_PER_UNIT, 0);
  const cannon = bodySprite('boss-cannon', buildBossCannonFrames, 4);

  const muzzle = createSprite(bakeSheet('boss-muzzle', buildBossMuzzleFrames), { anchorX: 0.5, anchorY: 0.5 });
  muzzle.renderOrder = bandOrder(RENDER_BAND.boss, 5);
  muzzle.position.set(BOSS_MUZZLE_PX.x / PX_PER_UNIT, BOSS_MUZZLE_PX.y / PX_PER_UNIT, 0.02);

  const eyes = bodySprite('boss-eyes', buildBossEyeFrames, 6);
  const fx = bodySprite('boss-fx', buildBossFxFrames, 7);

  turretPivot.add(turret, cannonPivot);
  cannonPivot.add(cannon, muzzle);
  group.add(hull, tracks, turretPivot, eyes, fx);
  group.position.z = 15;

  const parts: AnimatedParts = {
    hull,
    tracks,
    turretPivot,
    turret,
    cannonPivot,
    cannon,
    muzzle,
    eyes,
    fx,
  };
  group.userData.parts = parts;
  group.userData.animate = animateBoss as AnimateFn;
  group.userData.die = dieBoss as DieFn;
  group.userData.dieMs = DIE_MS;
  group.userData.explodeAtStart = true;
  return group;
}
