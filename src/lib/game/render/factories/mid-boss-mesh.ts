import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import {
  buildMidBossFrames,
  MID_BOSS_DIE_MS,
  MID_BOSS_BLINK_MS,
} from './mid-boss-frames.js';
import type { MidBossKind } from '../../mid-bosses.js';

// Pixel-art mid-boss. Presentation only (render/). Group origin = hitbox bottom-centre = ground line.
// Sprites are authored facing RIGHT; root.scale.x flips.

const DIE_MS = MID_BOSS_DIE_MS;
const MOVE_MS = 100;
const WINDUP_FRAME_MS = 120;
const CHARGE_FRAME_MS = 70;
const FIRE_FRAME_MS = 80;
const RECOVER_FRAME_MS = 140;

function animateMidBoss(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  _dt: number,
  _local: AnimLocal,
): void {
  root.scale.x = state.facingRight ? 1 : -1;

  const body = parts.body as SpriteMesh;
  const dmg = (state.phase ?? 1) >= 2 ? 'D' : '';

  // the flash never covers a warning: rapid fire would hide the wind-up pose
  if ((state.hitFlash ?? 0) > 0 && !state.telegraph) {
    body.setFrame('hit' + dmg, 0);
    return;
  }

  const ms = state.stateMs ?? state.tMs;
  if (state.telegraph) {
    const key =
      state.attack === 'mortar' ? 'windupMortar' :
      state.attack === 'burst' ? 'windupBurst' :
      'windupCharge';
    body.setFrame(key + dmg, Math.floor(ms / WINDUP_FRAME_MS));
    return;
  }

  if (state.midState === 'attack') {
    if (state.attack === 'charge') body.setFrame('charge' + dmg, Math.floor(ms / CHARGE_FRAME_MS));
    else body.setFrame('fire' + dmg, Math.floor(ms / FIRE_FRAME_MS));
    return;
  }

  if (state.midState === 'recover') {
    body.setFrame('recover' + dmg, Math.floor(ms / RECOVER_FRAME_MS));
    return;
  }

  if (Math.abs(state.vx) > 0.05) body.setFrame('move' + dmg, Math.floor(state.tMs / MOVE_MS));
  else body.setFrame('move' + dmg, 0);
}

function dieMidBoss(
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
  const k = Math.min(1, elapsed / DIE_MS);
  const shake = 0.06 + (1 - k) * 0.1;
  root.position.x = (local.baseX ?? 0) + Math.sin(elapsed * 0.13) * shake + Math.sin(elapsed * 0.37) * shake * 0.5;
  root.position.y = (local.baseY ?? 0) - 0.35 * k * k + Math.sin(elapsed * 0.21) * 0.025;
  root.rotation.z = -0.35 * k;

  const body = parts.body as SpriteMesh;
  body.setFrame(k < 0.5 ? 'hitD' : 'dD', 0);

  root.visible =
    elapsed < DIE_MS &&
    (elapsed < DIE_MS - MID_BOSS_BLINK_MS || Math.floor(elapsed / 45) % 2 === 0);
}

export function createMidBossMesh(kind: MidBossKind = 'celeng'): THREE.Group {
  const group = new THREE.Group();
  const sheet = bakeSheet(`midboss-${kind}`, () => buildMidBossFrames(kind));
  const body = createSprite(sheet, { anchorX: 0.5, anchorY: 1 });
  body.renderOrder = bandOrder(RENDER_BAND.boss, 0);
  body.setFrame('move', 0);
  group.add(body);
  group.position.z = 15;

  const parts: AnimatedParts = { body };
  group.userData.parts = parts;
  group.userData.animate = animateMidBoss as AnimateFn;
  group.userData.die = dieMidBoss as DieFn;
  group.userData.dieMs = DIE_MS;
  group.userData.explodeAtStart = true;
  return group;
}
