import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, type SpriteMesh, type SpriteSheet } from '../pixel/sprite.js';
import { buildSoldierFrames } from './soldier-frames.js';

// ---- Soldier ----

const SOLDIER_DIE_MS = 650;
const SOLDIER_BLINK_MS = 200;

function soldierSheet(): SpriteSheet {
  return bakeSheet('enemy-soldier', buildSoldierFrames);
}

function animateSoldier(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  const sprite = parts.body as SpriteMesh;
  const moving = Math.abs(state.vx) > 0.1;
  if (state.hitFlash !== undefined && state.hitFlash > 0) {
    root.scale.x = state.facingRight ? 1 : -1;
    sprite.setFrame('hit', 0);
    return;
  }
  if (state.muzzleFlash > 0) {
    root.scale.x = state.facingRight ? 1 : -1;
    sprite.setFrame('shoot', state.muzzleFlash > 1 ? 0 : 1);
    return;
  }
  if (state.alert) {
    // hold and aim at the player
    root.scale.x = state.facingRight ? 1 : -1;
    sprite.setFrame('aim', Math.floor(state.tMs / 400));
    return;
  }
  root.scale.x = state.vx < 0 ? -1 : 1;
  if (moving) {
    local.walkT += dt * 0.0126;
    const phase = (local.walkT % (Math.PI * 2)) / (Math.PI * 2);
    sprite.setFrame('walk', Math.floor(phase * 8));
  } else {
    sprite.setFrame('idle', Math.floor(state.tMs / 250));
  }
}

function dieSoldier(
  root: THREE.Object3D,
  parts: AnimatedParts,
  tMs: number,
  local: AnimLocal,
): void {
  const sprite = parts.body as SpriteMesh;
  if (local.dieInit !== 1) {
    local.dieInit = 1;
    local.ox = root.position.x;
    local.oy = root.position.y;
  }
  const t = Math.min(1, tMs / SOLDIER_DIE_MS);
  const ease = 1 - (1 - t) * (1 - t);
  const facing = root.scale.x < 0 ? -1 : 1;
  // slide back a little, relative to facing
  root.position.x = local.ox - facing * 0.35 * ease;
  root.position.y = local.oy;
  const frame = Math.min(6, Math.floor((tMs / SOLDIER_DIE_MS) * 7));
  sprite.setFrame('die', frame);
  // blink in the final ms
  const left = SOLDIER_DIE_MS - tMs;
  root.visible = left > SOLDIER_BLINK_MS || Math.floor(tMs / 50) % 2 === 0;
}

export function createSoldierMesh(): THREE.Group {
  const group = new THREE.Group();
  const sprite = createSprite(soldierSheet(), { anchorX: 0.5, anchorY: 1, z: 0 });
  sprite.renderOrder = bandOrder(RENDER_BAND.soldier);
  group.add(sprite);
  group.position.z = 15;

  const parts: AnimatedParts = { body: sprite };
  group.userData.parts = parts;
  group.userData.animate = animateSoldier as AnimateFn;
  group.userData.die = dieSoldier as DieFn;
  group.userData.dieMs = SOLDIER_DIE_MS;
  group.userData.explodeAtStart = true;
  return group;
}

// ---- Turret ----

// Turret and drone meshes live in their own modules.
export { createTurretMesh } from './turret-mesh.js';
export { createDroneMesh } from './drone-mesh.js';
