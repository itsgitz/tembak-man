import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import { DEFAULT_HERO, type HeroId } from '../../heroes.js';
import { KNIFE_MS } from '../../systems/knife.js';
import type { WeaponId } from '../../weapons.js';
import { KNIFE_FRAMES } from './player-knife.js';
import {
  buildPlayerLegsFrames,
  buildPlayerTorsoFrames,
  FLASH_LOOK,
  FRAME_W,
  FRAME_H,
  FLASH_W,
  FLASH_H,
  FLASH_UP_W,
  FLASH_UP_H,
  MUZZLE_X,
  MUZZLE_Y,
  AIM_MUZZLE_X,
  AIM_MUZZLE_Y,
  AIM_SHOOT_KICK,
  SHOOT_KICK,
  CROUCH_GUN_DROP,
  RUN_BOB,
} from './player-frames.js';

// Pixel sprite player: legs, torso and muzzle flashes in one group. The look comes from the hero id.
// Feet sit at the group origin (hitbox bottom-centre). 16 px = 1 world unit.

const PX = 16;
/** Run frame time at full speed (PLAYER MOVE_SPEED = 8 units/s), in ms. */
const RUN_FRAME_MS = 70;
const FULL_SPEED = 8;
const IDLE_FRAME_MS = 250;
const FLASH_FRAME_MS = 27;
const SHOOT_FRAME_MS = 27;

// Sheet keys carry the hero id, so two heroes never share a cached atlas. Flash sheets are shared.
const legsSheet = (hero: HeroId) => bakeSheet(`player-legs-${hero}`, () => buildPlayerLegsFrames(hero));
const torsoSheet = (hero: HeroId) => bakeSheet(`player-torso-${hero}`, () => buildPlayerTorsoFrames(hero));
// Flash sprites per weapon. Pistol and machine gun share one set; shotgun and rocket have their own.
// Each part is one sprite; animatePlayer shows only the weapon's pair.
const FLASH_PARTS: Record<WeaponId, { flash: string; flashUp: string }> = {
  pistol: { flash: 'flash', flashUp: 'flashUp' },
  machinegun: { flash: 'flash', flashUp: 'flashUp' },
  shotgun: { flash: 'flashShotgun', flashUp: 'flashShotgunUp' },
  rocket: { flash: 'flashRocket', flashUp: 'flashRocketUp' },
};
const ALL_FLASH_PARTS = ['flash', 'flashUp', 'flashShotgun', 'flashShotgunUp', 'flashRocket', 'flashRocketUp'];
const FLASH_SHEET_KEY: Record<WeaponId, string> = {
  pistol: 'player-flash', machinegun: 'player-flash', shotgun: 'player-flash-shotgun', rocket: 'player-flash-rocket',
};
const flashSheet = (weapon: WeaponId) => bakeSheet(FLASH_SHEET_KEY[weapon], FLASH_LOOK[weapon].horizontal);
const flashUpSheet = (weapon: WeaponId) => bakeSheet(`${FLASH_SHEET_KEY[weapon]}-up`, FLASH_LOOK[weapon].up);

// Muzzle origin in world units from the feet (the flash sprite is anchored at its left-centre pixel).
const FLASH_ANCHOR_X = 4;
const TIP_X = (MUZZLE_X - FRAME_W / 2) / PX;
const TIP_Y = (FRAME_H - MUZZLE_Y) / PX;
// Aim-up muzzle: column 44 is 0.75 units right of the origin, row 20 is 2.25 units up.
const AIM_TIP_X = (AIM_MUZZLE_X - FRAME_W / 2) / PX;
const AIM_TIP_Y = (FRAME_H - AIM_MUZZLE_Y) / PX;

function animatePlayer(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  const driving = !!state.driving;
  root.scale.x = state.facingRight ? 1 : -1;
  root.visible = driving ? true : state.invincible ? Math.floor(state.tMs / 100) % 2 === 0 : true;

  const legs = parts.legs as SpriteMesh;
  const torso = parts.torso as SpriteMesh;
  // show only the weapon's flash pair
  for (const name of ALL_FLASH_PARTS) parts[name].visible = false;
  if (driving) {
    // in the tank: idle pose only, no gun flash, crouch, aim or knife above the hatch
    legs.setFrame('idle', 0);
    torso.setFrame('idle', 0);
    torso.position.set(0, 0, torso.position.z);
    return;
  }
  const pair = FLASH_PARTS[state.weapon ?? 'pistol'];
  const flash = parts[pair.flash] as SpriteMesh;
  const flashUp = parts[pair.flashUp] as SpriteMesh;

  const aim = !!state.aimUp;
  const crouch = !!state.crouching && state.grounded;
  const moving = Math.abs(state.vx) > 0.5 && state.grounded && !crouch;
  let legAnim: string;
  let legIdx = 0;
  let torsoAnim: string;
  let torsoIdx = 0;

  if (!state.grounded) {
    local.walkT = 0;
    legAnim = state.vy > 0 ? 'jumpUp' : 'fall';
    torsoAnim = aim ? 'aimJump' : 'jump';
    torsoIdx = state.vy > 0 ? 0 : 1;
  } else if (crouch) {
    // crouched: no run, so the legs hold the one-knee pose and the torso breathes in place
    local.walkT = 0;
    legAnim = 'crouch';
    torsoAnim = 'crouchIdle';
    torsoIdx = Math.floor(state.tMs / IDLE_FRAME_MS);
  } else if (moving) {
    local.walkT += (dt / RUN_FRAME_MS) * Math.min(1.5, Math.abs(state.vx) / FULL_SPEED);
    legIdx = Math.floor(local.walkT);
    legAnim = 'run';
    torsoAnim = aim ? 'aimRun' : 'run';
    torsoIdx = legIdx;
  } else {
    legAnim = 'idle';
    torsoAnim = aim ? 'aimIdle' : 'idle';
    torsoIdx = Math.floor(state.tMs / IDLE_FRAME_MS);
  }
  if (!state.grounded && aim) torsoIdx = 0;

  // the knife swing has priority over shoot, aim, run and idle; no muzzle flash while it plays
  const knifing = (state.knifeMs ?? 0) > 0;
  const shooting = !knifing && state.muzzleFlash > 0;
  let kick = 0;
  let kickDown = 0;
  if (shooting) {
    // muzzleFlash counts down from the shot's length: frame 0 at the kick, then recover in thirds
    const left = state.muzzleFlash;
    const total = state.flashMs ?? 80;
    torsoIdx = left > (total * 2) / 3 ? 0 : left > total / 3 ? 1 : 2;
    if (crouch) {
      // the crouch gun is lower: the flash sits CROUCH_GUN_DROP px lower too
      torsoAnim = 'crouchShoot';
      kick = SHOOT_KICK[torsoIdx];
      flash.visible = true;
      flash.setFrame('flash', Math.floor(state.tMs / FLASH_FRAME_MS));
      flash.position.x = TIP_X + kick / PX;
    } else if (aim) {
      torsoAnim = 'aimShoot';
      kickDown = AIM_SHOOT_KICK[torsoIdx];
      flashUp.visible = true;
      flashUp.setFrame('flashUp', Math.floor(state.tMs / FLASH_FRAME_MS));
      flashUp.position.x = AIM_TIP_X;
      flashUp.position.y = AIM_TIP_Y - kickDown / PX;
    } else {
      torsoAnim = 'shoot';
      kick = SHOOT_KICK[torsoIdx];
      flash.visible = true;
      flash.setFrame('flash', Math.floor(state.tMs / FLASH_FRAME_MS));
      flash.position.x = TIP_X + kick / PX;
    }
  }

  if (knifing) {
    // frame 0 is the wind-up, the last frame is the recover
    const swing = 1 - (state.knifeMs ?? 0) / KNIFE_MS;
    torsoAnim = crouch ? 'crouchKnife' : 'knife';
    torsoIdx = Math.max(0, Math.min(KNIFE_FRAMES - 1, Math.floor(swing * KNIFE_FRAMES)));
  }

  // shoot and knife frames have no baked bob: shift torso and flash by the run bob so they track the legs
  const runBob = (shooting || knifing) && moving ? RUN_BOB[legIdx % RUN_BOB.length] / PX : 0;
  torso.position.y = runBob;
  const crouchDrop = crouch ? CROUCH_GUN_DROP / PX : 0;
  flash.position.y = TIP_Y - crouchDrop + runBob;
  flashUp.position.y += runBob;

  legs.setFrame(legAnim, legIdx);
  torso.setFrame(torsoAnim, torsoIdx);
}

export function createPlayerMesh(hero: HeroId = DEFAULT_HERO): THREE.Group {
  const group = new THREE.Group();

  const legs = createSprite(legsSheet(hero), { anchorX: 0.5, anchorY: 1, z: 0 });
  const torso = createSprite(torsoSheet(hero), { anchorX: 0.5, anchorY: 1, z: 0.1 });
  const parts: AnimatedParts = { legs, torso };
  const flashParts: { name: string; sprite: SpriteMesh }[] = [];
  for (const weapon of Object.keys(FLASH_PARTS) as WeaponId[]) {
    const pair = FLASH_PARTS[weapon];
    if (parts[pair.flash]) continue; // pistol and machine gun share the same two sprites
    // horizontal flash: its left-centre pixel sits on the muzzle
    const flash = createSprite(flashSheet(weapon), { anchorX: FLASH_ANCHOR_X / FLASH_W, anchorY: 0.5, z: 0.2 });
    flash.position.set(TIP_X, TIP_Y, 0.2);
    // aim-up flash: bottom centre of its frame sits on the raised muzzle
    const flashUp = createSprite(flashUpSheet(weapon), { anchorX: 0.5, anchorY: 1, z: 0.2 });
    flashUp.position.set(AIM_TIP_X, AIM_TIP_Y, 0.2);
    flash.renderOrder = bandOrder(RENDER_BAND.player, 3);
    flashUp.renderOrder = bandOrder(RENDER_BAND.player, 3);
    parts[pair.flash] = flash;
    parts[pair.flashUp] = flashUp;
    flashParts.push({ name: pair.flash, sprite: flash }, { name: pair.flashUp, sprite: flashUp });
  }
  for (const { sprite } of flashParts) sprite.visible = false;
  legs.renderOrder = bandOrder(RENDER_BAND.player, 1);
  torso.renderOrder = bandOrder(RENDER_BAND.player, 2);

  group.add(legs, torso, ...flashParts.map((f) => f.sprite));
  group.position.z = 15;

  const animate: AnimateFn = animatePlayer;
  group.userData.parts = parts;
  group.userData.animate = animate;
  group.userData.hero = hero;

  return group;
}

