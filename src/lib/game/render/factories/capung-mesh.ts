import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, type SpriteMesh } from '../pixel/sprite.js';
import {
  buildCapungFrames,
  CAPUNG_DIE_MS,
  CAPUNG_BLINK_MS,
  CAPUNG_CRASH_MS,
} from './capung-frames.js';

// Pixel-art flying boss (CAPUNG). Presentation only (render/). Group origin = hitbox bottom-centre.
// Sprites are authored facing RIGHT; root.scale.x flips.

const DIE_MS = CAPUNG_DIE_MS;
const WINDUP_FRAME_MS = 120;
const ATTACK_FRAME_MS = 90;
const RECOVER_FRAME_MS = 150;
const FLY_FRAME_MS = 90;
const TILT_RADIANS = 0.08;
/** Height of the body centre above the origin, in units: the pivot of the death spin. */
const BODY_CENTRE_Y = 1.2;
/** Part of the fall that the death spin takes. */
const SPIN_END = 0.75;

function damageSuffix(level: number): string {
  return level >= 2 ? 'DD' : level >= 1 ? 'D' : '';
}

function animateCapung(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  _dt: number,
  local: AnimLocal,
): void {
  root.scale.x = state.facingRight ? 1 : -1;

  const phase = state.phase ?? 1;
  const dmgLevel = phase >= 3 ? 2 : phase >= 2 ? 1 : 0;
  local.dmg = dmgLevel;
  const suffix = damageSuffix(dmgLevel);

  const moving = Math.abs(state.vx) > 0.05;
  root.rotation.z = moving ? -TILT_RADIANS * (state.facingRight ? 1 : -1) : 0;

  const body = parts.body as SpriteMesh;
  // the hit flash never covers a telegraph wind-up
  if ((state.hitFlash ?? 0) > 0 && !state.telegraph) {
    body.setFrame('hit' + suffix, 0);
    return;
  }

  const ms = state.stateMs ?? state.tMs;
  if (state.telegraph) {
    const key =
      state.attack === 'bombs' ? 'windupBombs' :
      state.attack === 'rain' ? 'windupRain' :
      'windupAim';
    body.setFrame(key + suffix, Math.floor(ms / WINDUP_FRAME_MS));
    return;
  }

  if (state.midState === 'attack') {
    const key =
      state.attack === 'bombs' ? 'attackBombs' :
      state.attack === 'rain' ? 'attackRain' :
      'attackAim';
    body.setFrame(key + suffix, Math.floor(ms / ATTACK_FRAME_MS));
    return;
  }

  if (state.midState === 'recover') {
    body.setFrame('recover' + suffix, Math.floor(ms / RECOVER_FRAME_MS));
    return;
  }

  body.setFrame('fly' + suffix, Math.floor(state.tMs / FLY_FRAME_MS));
}

function dieCapung(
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
  const baseX = local.baseX ?? 0;
  const baseY = local.baseY ?? 1;
  const groundY = 1;

  const fall = Math.min(1, elapsed / CAPUNG_CRASH_MS);
  const y = baseY - (baseY - groundY) * fall * fall;
  const crashT = Math.max(0, elapsed - CAPUNG_CRASH_MS);
  const crashShake = elapsed >= CAPUNG_CRASH_MS ? Math.max(0, 1 - crashT / 500) : 0;
  root.position.x = baseX + Math.sin(elapsed * 0.006) * 0.35 * (1 - fall) + Math.sin(elapsed * 0.05) * 0.06 * crashShake;
  // one full turn around the body centre, finished before the ground, so the nose never sinks into it
  const spin = elapsed < CAPUNG_CRASH_MS
    ? Math.min(1, fall / SPIN_END) * Math.PI * 2
    : Math.sin(crashT * 0.04) * 0.12 * crashShake;
  root.rotation.z = spin;
  root.position.x += Math.sin(spin) * BODY_CENTRE_Y;
  root.position.y = Math.max(groundY, y) + (1 - Math.cos(spin)) * BODY_CENTRE_Y;

  const suffix = damageSuffix(local.dmg ?? 0);
  const body = parts.body as SpriteMesh;
  if (elapsed < 140) body.setFrame('hit' + suffix, 0);
  else if (crashT > 0 && crashT < 240) body.setFrame((Math.floor(elapsed / 40) % 2 === 0 ? 'dW' : 'dead') + suffix, 0);
  else body.setFrame('dead' + suffix, 0);

  root.visible =
    elapsed < DIE_MS &&
    (elapsed < DIE_MS - CAPUNG_BLINK_MS || Math.floor(elapsed / 45) % 2 === 0);
}

export function createCapungMesh(): THREE.Group {
  const group = new THREE.Group();
  const sheet = bakeSheet('boss-capung', () => buildCapungFrames());
  const body = createSprite(sheet, { anchorX: 0.5, anchorY: 1 });
  body.renderOrder = bandOrder(RENDER_BAND.boss, 1);
  body.setFrame('fly', 0);
  group.add(body);
  group.position.z = 15;

  const parts: AnimatedParts = { body };
  group.userData.parts = parts;
  group.userData.animate = animateCapung as AnimateFn;
  group.userData.die = dieCapung as DieFn;
  group.userData.dieMs = DIE_MS;
  group.userData.explodeAtStart = true;
  group.userData.groundBurstMs = CAPUNG_CRASH_MS;
  return group;
}
