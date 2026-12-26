import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';
import { buildRewardFrames, REWARD_GLINT_FRAMES } from './reward-frames.js';
import { CRATE_BOB } from './crate-mesh.js';
import type { Reward } from '../../rewards.js';

// Reward item a freed prisoner drops (grenades or points). Same bob and glint timing as the weapon crate.

const BOB_PERIOD_MS = 1400;
const GLINT_MS = 150;

const animateReward: AnimateFn = (
  _root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  _dt: number,
  _local: AnimLocal,
): void => {
  const sprite = parts.sprite as SpriteMesh;
  sprite.setFrame('idle', Math.floor(state.tMs / GLINT_MS) % REWARD_GLINT_FRAMES);
  sprite.position.y = CRATE_BOB * 0.5 * (1 + Math.sin((state.tMs / BOB_PERIOD_MS) * Math.PI * 2));
};

/** A grenade bundle or a points medal. Weapon drops use the crate mesh. */
export function createRewardMesh(kind: Exclude<Reward['kind'], 'weapon'>): THREE.Group {
  const sheet = bakeSheet(`reward-${kind}`, () => buildRewardFrames(kind));
  const group = new THREE.Group();
  const sprite = createSprite(sheet, { anchorX: 0.5, anchorY: 1, z: 0 });
  sprite.renderOrder = bandOrder(RENDER_BAND.pickup);
  sprite.setFrame('idle', 0);
  group.add(sprite);

  const parts: AnimatedParts = { sprite };
  group.userData.parts = parts;
  group.userData.animate = animateReward;
  return group;
}
