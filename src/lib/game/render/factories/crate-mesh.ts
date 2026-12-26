import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';
import { buildCrateFrames, type CrateWeapon } from './crate-frames.js';

// Weapon crate: a static pickup. The sprite stands on the group origin (bottom centre) and bobs up and
// down by CRATE_BOB inside the group. The glint steps across the brass every GLINT_MS.

/** Total vertical travel of the bob, in world units. */
export const CRATE_BOB = 0.1;
const BOB_PERIOD_MS = 1400;
const GLINT_MS = 150;
const GLINT_FRAMES = 4;

const animateCrate: AnimateFn = (
  _root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  _dt: number,
  _local: AnimLocal,
): void => {
  const sprite = parts.sprite as SpriteMesh;
  sprite.setFrame('idle', Math.floor(state.tMs / GLINT_MS) % GLINT_FRAMES);
  sprite.position.y = CRATE_BOB * 0.5 * (1 + Math.sin((state.tMs / BOB_PERIOD_MS) * Math.PI * 2));
};

/** One cached sheet per weapon, so each crate reads differently from a distance. */
export function createCrateMesh(weapon: CrateWeapon = 'machinegun'): THREE.Group {
  const sheet = bakeSheet(`crate-${weapon}`, () => buildCrateFrames(weapon));
  const group = new THREE.Group();
  const sprite = createSprite(sheet, { anchorX: 0.5, anchorY: 1, z: 0 });
  sprite.renderOrder = bandOrder(RENDER_BAND.pickup);
  sprite.setFrame('idle', 0);
  group.add(sprite);

  const parts: AnimatedParts = { sprite };
  group.userData.parts = parts;
  group.userData.animate = animateCrate;
  return group;
}
