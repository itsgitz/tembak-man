import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { bakeSheet, createSprite } from '../pixel/sprite.js';
import type { SpriteMesh, SpriteSheet } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { buildThrowerFrames } from './thrower-frames.js';
import { WINDUP_MS, THROW_HINT_MS } from '../../entities/thrower.js';

// Grenadier mesh. Same death rules as the rifle soldier: a short fall, then the soldier burst.

const THROWER_DIE_MS = 650;
const BLINK_MS = 100;
const RED = 0xff4a3a;
const YELLOW = 0xffe24a;

function throwerSheet(): SpriteSheet {
  return bakeSheet('enemy-thrower', buildThrowerFrames);
}

function animateThrower(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  const sprite = parts.body as SpriteMesh;
  const mat = sprite.material as THREE.MeshBasicMaterial;
  root.scale.x = state.facingRight ? 1 : -1;
  if (state.hitFlash !== undefined && state.hitFlash > 0) {
    sprite.setFrame('hit', 0);
    return;
  }
  if (state.telegraph) {
    // wind-up: the pose follows the progress, and the sprite blinks red and yellow near the throw
    const progress = Math.min(1, (state.windupMs ?? 0) / WINDUP_MS);
    sprite.setFrame('windup', Math.min(2, Math.floor(progress * 3)));
    const hot = progress > 0.67;
    mat.color.setHex(hot ? (Math.floor(state.tMs / BLINK_MS) % 2 === 0 ? RED : YELLOW) : 0xffffff);
    return;
  }
  mat.color.setHex(0xffffff);
  if ((state.throwMs ?? 0) > 0) {
    sprite.setFrame('throw', (state.throwMs ?? 0) > THROW_HINT_MS / 2 ? 0 : 1);
    return;
  }
  sprite.setFrame('idle', Math.floor(state.tMs / 250));
  void dt;
  void local;
}

function dieThrower(
  root: THREE.Object3D,
  parts: AnimatedParts,
  tMs: number,
  local: AnimLocal,
): void {
  const sprite = parts.body as SpriteMesh;
  if (local.dieInit !== 1) {
    (sprite.material as THREE.MeshBasicMaterial).color.setHex(0xffffff); // he may die in the warning blink
    local.dieInit = 1;
    local.ox = root.position.x;
    local.oy = root.position.y;
  }
  const t = Math.min(1, tMs / THROWER_DIE_MS);
  const ease = 1 - (1 - t) * (1 - t);
  const facing = root.scale.x < 0 ? -1 : 1;
  root.position.x = local.ox - facing * 0.35 * ease;
  root.position.y = local.oy;
  sprite.setFrame('die', Math.min(6, Math.floor((tMs / THROWER_DIE_MS) * 7)));
  const left = THROWER_DIE_MS - tMs;
  root.visible = left > 200 || Math.floor(tMs / 50) % 2 === 0;
}

export function createThrowerMesh(): THREE.Group {
  const group = new THREE.Group();
  const sprite = createSprite(throwerSheet(), { anchorX: 0.5, anchorY: 1, z: 0 });
  sprite.renderOrder = bandOrder(RENDER_BAND.soldier);
  group.add(sprite);
  group.position.z = 15;

  const parts: AnimatedParts = { body: sprite };
  group.userData.parts = parts;
  group.userData.animate = animateThrower as AnimateFn;
  group.userData.die = dieThrower as DieFn;
  group.userData.dieMs = THROWER_DIE_MS;
  group.userData.explodeAtStart = true;
  return group;
}
