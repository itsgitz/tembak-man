import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, type SpriteMesh, type SpriteSheet } from '../pixel/sprite.js';
import { buildShieldSoldierFrames } from './shield-soldier-frames.js';

// Shield soldier mesh: a riot shield in front. Shares the soldier band and death timing.

const SHIELD_DIE_MS = 650;
const SHIELD_BLINK_MS = 200;

function shieldSheet(): SpriteSheet {
  return bakeSheet('enemy-shield', buildShieldSoldierFrames);
}

/** Frame for the current state. Walk and idle loop; windup holds its last frame; bash and recover run their frames. */
function animateShield(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  const sprite = parts.body as SpriteMesh;
  root.scale.x = state.facingRight ? 1 : -1;
  if (state.hitFlash !== undefined && state.hitFlash > 0) {
    sprite.setFrame('hit', 0);
    return;
  }
  // a blocked bullet: the shield face flashes white for the flash time
  // (never over the wind-up or the bash: steady fire must not hide the warning)
  const attacking = state.shieldState === 'windup' || state.shieldState === 'bash';
  if (!attacking && state.shieldHitMs !== undefined && state.shieldHitMs > 0) {
    sprite.setFrame('hit', 0);
    return;
  }
  switch (state.shieldState) {
    // windup: draws back in 2 quick steps, then the shield blinks hot until the strike
    case 'windup': {
      const ms = state.stateMs ?? 0;
      sprite.setFrame('windup', ms < 100 ? 0 : ms < 200 ? 1 : 2 + (Math.floor(ms / 80) % 2));
      return;
    }
    case 'bash':
      sprite.setFrame('bash', (state.stateMs ?? 0) < 120 ? 0 : 1);
      return;
    case 'recover':
      sprite.setFrame('recover', (state.stateMs ?? 0) < 120 ? 0 : 1 + (Math.floor((state.stateMs ?? 0) / 180) % 3));
      return;
    case 'walk':
      local.walkT += dt * 0.0126;
      sprite.setFrame('walk', Math.floor(((local.walkT % (Math.PI * 2)) / (Math.PI * 2)) * 8));
      return;
    default:
      sprite.setFrame('idle', Math.floor(state.tMs / 250));
  }
}

function dieShield(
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
  const t = Math.min(1, tMs / SHIELD_DIE_MS);
  const ease = 1 - (1 - t) * (1 - t);
  const facing = root.scale.x < 0 ? -1 : 1;
  root.position.x = local.ox - facing * 0.35 * ease;
  root.position.y = local.oy;
  sprite.setFrame('die', Math.min(6, Math.floor((tMs / SHIELD_DIE_MS) * 7)));
  const left = SHIELD_DIE_MS - tMs;
  root.visible = left > SHIELD_BLINK_MS || Math.floor(tMs / 50) % 2 === 0;
}

export function createShieldSoldierMesh(): THREE.Group {
  const group = new THREE.Group();
  const sprite = createSprite(shieldSheet(), { anchorX: 0.5, anchorY: 1, z: 0 });
  sprite.renderOrder = bandOrder(RENDER_BAND.soldier);
  group.add(sprite);
  group.position.z = 15;

  const parts: AnimatedParts = { body: sprite };
  group.userData.parts = parts;
  group.userData.animate = animateShield as AnimateFn;
  group.userData.die = dieShield as DieFn;
  group.userData.dieMs = SHIELD_DIE_MS;
  group.userData.explodeAtStart = true;
  return group;
}
