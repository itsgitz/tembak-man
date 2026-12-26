import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';
import { buildPrisonerFrames, PRISONER_RUN_FRAMES } from './prisoner-frames.js';

// Rescued prisoner. The sprite stands on the group origin (bottom centre). Tied: a slow struggle that
// looks round. Freed: the rope drops and the arms go up for a few hundred ms. Running: the run cycle,
// mirrored to face the way it runs (left).

const SHEET_KEY = 'prisoner';
const TIED_MS = 260;
const FREED_MS_PER_FRAME = 240;
const RUN_WALK_RATE = 0.02; // radians per ms of the run cycle (matches the other walkers)

const animatePrisoner: AnimateFn = (
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void => {
  const sprite = parts.body as SpriteMesh;
  if (state.prisonerState === 'running') {
    root.scale.x = state.facingRight ? 1 : -1;
    local.walkT += dt * RUN_WALK_RATE;
    const phase = (local.walkT % (Math.PI * 2)) / (Math.PI * 2);
    sprite.setFrame('run', Math.floor(phase * PRISONER_RUN_FRAMES) % PRISONER_RUN_FRAMES);
    return;
  }
  if (state.prisonerState === 'freed') {
    root.scale.x = 1;
    const i = Math.min(2, Math.floor((state.stateMs ?? 0) / FREED_MS_PER_FRAME));
    sprite.setFrame('freed', i);
    return;
  }
  // tied (also the default when no state is given)
  root.scale.x = 1;
  sprite.setFrame('tied', Math.floor(state.tMs / TIED_MS) % 4);
};

export function createPrisonerMesh(): THREE.Group {
  const sheet = bakeSheet(SHEET_KEY, buildPrisonerFrames);
  const group = new THREE.Group();
  const sprite = createSprite(sheet, { anchorX: 0.5, anchorY: 1, z: 0 });
  sprite.renderOrder = bandOrder(RENDER_BAND.prisoner);
  sprite.setFrame('tied', 0);
  group.add(sprite);

  const parts: AnimatedParts = { body: sprite };
  group.userData.parts = parts;
  group.userData.animate = animatePrisoner;
  return group;
}
