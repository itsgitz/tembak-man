import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import {
  buildPlayerLegsFrames,
  buildPlayerTorsoFrames,
  buildPlayerFlashFrames,
  FRAME_W,
  FRAME_H,
  FLASH_W,
  FLASH_H,
  MUZZLE_X,
  MUZZLE_Y,
  SHOOT_KICK,
  RUN_BOB,
} from './player-frames.js';

// Pixel sprite player: three sprites in one group (legs, torso, muzzle flash).
// Feet sit at the group origin (hitbox bottom-centre). 16 px = 1 world unit.

const PX = 16;
/** Run frame time at full speed (PLAYER MOVE_SPEED = 8 units/s), in ms. */
const RUN_FRAME_MS = 70;
const FULL_SPEED = 8;
const IDLE_FRAME_MS = 250;
const FLASH_FRAME_MS = 27;
const SHOOT_FRAME_MS = 27;

const legsSheet = () => bakeSheet('player-legs', buildPlayerLegsFrames);
const torsoSheet = () => bakeSheet('player-torso', buildPlayerTorsoFrames);
const flashSheet = () => bakeSheet('player-flash', buildPlayerFlashFrames);

// Muzzle origin in world units from the feet (the flash sprite is anchored at its left-centre pixel).
const FLASH_ANCHOR_X = 4;
const TIP_X = (MUZZLE_X - FRAME_W / 2) / PX;
const TIP_Y = (FRAME_H - MUZZLE_Y) / PX;

function animatePlayer(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  root.scale.x = state.facingRight ? 1 : -1;
  root.visible = state.invincible ? Math.floor(state.tMs / 100) % 2 === 0 : true;

  const legs = parts.legs as SpriteMesh;
  const torso = parts.torso as SpriteMesh;
  const flash = parts.flash as SpriteMesh;

  const moving = Math.abs(state.vx) > 0.5 && state.grounded;
  let legAnim: string;
  let legIdx = 0;
  let torsoAnim: string;
  let torsoIdx = 0;

  if (!state.grounded) {
    local.walkT = 0;
    legAnim = state.vy > 0 ? 'jumpUp' : 'fall';
    torsoAnim = 'jump';
    torsoIdx = state.vy > 0 ? 0 : 1;
  } else if (moving) {
    local.walkT += (dt / RUN_FRAME_MS) * Math.min(1.5, Math.abs(state.vx) / FULL_SPEED);
    legIdx = Math.floor(local.walkT);
    legAnim = 'run';
    torsoAnim = 'run';
    torsoIdx = legIdx;
  } else {
    legAnim = 'idle';
    torsoAnim = 'idle';
    torsoIdx = Math.floor(state.tMs / IDLE_FRAME_MS);
  }

  const shooting = state.muzzleFlash > 0;
  let kick = 0;
  if (shooting) {
    // muzzleFlash counts down from 80 ms: frame 0 at the kick, then recover
    const left = state.muzzleFlash;
    torsoIdx = left > 53 ? 0 : left > 27 ? 1 : 2;
    torsoAnim = 'shoot';
    kick = SHOOT_KICK[torsoIdx];
    flash.visible = true;
    flash.setFrame('flash', Math.floor(state.tMs / FLASH_FRAME_MS));
    flash.position.x = TIP_X + kick / PX;
  } else {
    flash.visible = false;
  }

  // shoot frames have no baked bob: shift torso and flash by the run bob so they track the legs
  const runBob = shooting && moving ? RUN_BOB[legIdx] / PX : 0;
  torso.position.y = runBob;
  flash.position.y = TIP_Y + runBob;

  legs.setFrame(legAnim, legIdx);
  torso.setFrame(torsoAnim, torsoIdx);
}

export function createPlayerMesh(): THREE.Group {
  const group = new THREE.Group();

  const legs = createSprite(legsSheet(), { anchorX: 0.5, anchorY: 1, z: 0 });
  const torso = createSprite(torsoSheet(), { anchorX: 0.5, anchorY: 1, z: 0.1 });
  const flash = createSprite(flashSheet(), { anchorX: FLASH_ANCHOR_X / FLASH_W, anchorY: 0.5, z: 0.2 });
  flash.position.set(TIP_X, TIP_Y, 0.2);
  flash.visible = false;
  legs.renderOrder = bandOrder(RENDER_BAND.player, 1);
  torso.renderOrder = bandOrder(RENDER_BAND.player, 2);
  flash.renderOrder = bandOrder(RENDER_BAND.player, 3);


  group.add(legs, torso, flash);
  group.position.z = 15;

  const parts: AnimatedParts = { legs, torso, flash };
  const animate: AnimateFn = animatePlayer;
  group.userData.parts = parts;
  group.userData.animate = animate;

  return group;
}

