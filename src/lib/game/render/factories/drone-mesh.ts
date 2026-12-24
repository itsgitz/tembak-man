import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, PX_PER_UNIT, type SpriteMesh } from '../pixel/sprite.js';
import type { Pix } from '../pixel/pix.js';
import {
  DRONE_FH,
  DRONE_HULL_Y,
  buildDroneHullFrames,
  buildDroneLightFrames,
  buildDroneNavFrames,
  buildDroneRotorFrames,
} from './drone-frames.js';

// Pixel-art gunship drone. Presentation only (render/). Hitbox 1.2 x 0.8 units.
// Group origin = hitbox bottom-centre. The body group sits at the hull centre, so banking and
// bobbing turn about the hull, not the ground.

const DIE_MS = 500;
const FALL_UNITS = 1.2;
const SPIN_PER_MS = 0.024;
const BANK_STEP = 0.0873; // 5 degrees
const BANK_MAX = 0.17;
const BANK_GAIN = 0.04;
const HOVER_AMP = 0.035;
const HOVER_MS = 260;
const ROTOR_MS_PER_FRAME = 35;
const BLINK_MS_PER_FRAME = 350;
const FIRE_MS_PER_FRAME = 50;
const TELE_MS_PER_FRAME = 90;

/** Hull centre height above the root origin. */
const HULL_UNITS = (DRONE_FH - DRONE_HULL_Y) / PX_PER_UNIT;
const HULL_ANCHOR_Y = DRONE_HULL_Y / DRONE_FH;

function bodySprite(key: string, build: () => Record<string, Pix[]>, order: number): SpriteMesh {
  const s = createSprite(bakeSheet(key, build), { anchorX: 0.5, anchorY: HULL_ANCHOR_Y });
  s.renderOrder = bandOrder(RENDER_BAND.drone, order);
  return s;
}

function animateDrone(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  const hit = (state.hitFlash ?? 0) > 0;
  const t = state.tMs;

  // bank by x speed, snapped to 5-degree steps and clamped
  const raw = Math.max(-BANK_MAX, Math.min(BANK_MAX, state.vx * BANK_GAIN));
  const bank = -Math.round(raw / BANK_STEP) * BANK_STEP;
  root.rotation.z = bank;
  local.bank = bank;

  // hover bob about the hull centre
  parts.body.position.y = HULL_UNITS + Math.sin(t / HOVER_MS) * HOVER_AMP;

  (parts.hull as SpriteMesh).setFrame(hit ? 'hit' : 'idle', 0);
  (parts.rotors as SpriteMesh).setFrame(hit ? 'spinH' : 'spin', Math.floor(t / ROTOR_MS_PER_FRAME));
  (parts.nav as SpriteMesh).setFrame('blink', Math.floor(t / BLINK_MS_PER_FRAME));

  // lights: muzzle flash beats telegraph beats idle
  const lights = parts.lights as SpriteMesh;
  if ((state.muzzleFlash ?? 0) > 0) {
    local.flashT = (local.flashT ?? 0) + dt;
    lights.setFrame(hit ? 'fireH' : 'fire', Math.min(2, Math.floor(local.flashT / FIRE_MS_PER_FRAME)));
  } else {
    local.flashT = 0;
    if (state.telegraph) lights.setFrame(hit ? 'teleH' : 'tele', Math.floor(t / TELE_MS_PER_FRAME));
    else lights.setFrame(hit ? 'idleH' : 'idle', 0);
  }
}

function dieDrone(
  root: THREE.Object3D,
  parts: AnimatedParts,
  tMs: number,
  local: AnimLocal,
): void {
  if (!local.dieInit) {
    local.dieInit = 1;
    local.baseX = root.position.x;
    local.baseY = root.position.y;
  }
  const k = Math.min(1, tMs / DIE_MS);
  const theta = (local.bank ?? 0) + tMs * SPIN_PER_MS;

  // spin about the hull centre, then fall under gravity
  const bx = local.baseX ?? 0;
  const by = local.baseY ?? 0;
  root.rotation.z = theta;
  root.position.x = bx + HULL_UNITS * Math.sin(theta);
  root.position.y = by + HULL_UNITS * (1 - Math.cos(theta)) - FALL_UNITS * k * k;

  // flicker: the hull strobes white, the nav light goes out, then the drone blinks out
  (parts.hull as SpriteMesh).setFrame(Math.floor(tMs / 60) % 2 === 0 ? 'hit' : 'idle', 0);
  (parts.nav as THREE.Object3D).visible = false;
  root.visible = tMs < 220 || Math.floor(tMs / 50) % 2 === 0;
}

export function createDroneMesh(): THREE.Group {
  const group = new THREE.Group();

  // the body group sits at the hull centre; every sprite anchors there
  const body = new THREE.Group();
  body.position.set(0, HULL_UNITS, 0);
  const hull = bodySprite('drone-hull', buildDroneHullFrames, 1);
  const rotors = bodySprite('drone-rotors', buildDroneRotorFrames, 2);
  const lights = bodySprite('drone-lights', buildDroneLightFrames, 3);
  const nav = bodySprite('drone-nav', buildDroneNavFrames, 4);
  body.add(hull, rotors, lights, nav);

  group.add(body);
  group.position.z = 15;

  const parts: AnimatedParts = { body, hull, rotors, lights, nav };
  group.userData.parts = parts;
  group.userData.animate = animateDrone as AnimateFn;
  group.userData.die = dieDrone as DieFn;
  group.userData.dieMs = DIE_MS;
  group.userData.explodeAtStart = false;
  return group;
}
