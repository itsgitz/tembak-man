import * as THREE from 'three';
import { RENDER_BAND, bandOrder } from './render-bands.js';
import { bakeSheet, createSprite, PX_PER_UNIT, type SpriteMesh } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';
import { VEHICLE_UP_MUZZLE_DX, VEHICLE_UP_MUZZLE_Y } from '../../entities/vehicle.js';
import type { Pix } from '../pixel/pix.js';
import {
  VEHICLE_HEAD_DX,
  VEHICLE_DRIVE_RAISE,
  buildVehicleTrackFrames,
  buildVehicleHullFrames,
  buildVehicleShellFrames,
  buildVehicleHeadFrames,
  buildVehicleFxFrames,
  buildVehicleFlashFrames,
  buildVehicleArrowFrames,
} from './vehicle-frames.js';

export { VEHICLE_HEAD_DX, VEHICLE_DRIVE_RAISE };

// KURA tank mesh. Presentation only (render/). Group origin = hitbox bottom-centre = ground line.
// Sprites are authored facing RIGHT; root.scale.x flips. Layers: treads, hull, shell turret,
// turtle head/cannon, damage fx, arrow, muzzle flash.

const PART_ORDER: Record<string, number> = {
  tracks: 0,
  hull: 1,
  shell: 2,
  head: 3,
  fx: 4,
  arrow: 5,
  flash: 6,
};

type SheetBuild = () => Record<string, Pix[]>;

function partSprite(key: string, build: SheetBuild, opts: { anchorX?: number; anchorY?: number } = {}): SpriteMesh {
  const sheet = bakeSheet(key, build);
  return createSprite(sheet, { anchorX: opts.anchorX ?? 0.5, anchorY: opts.anchorY ?? 1, z: 0 });
}

function animateVehicle(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  root.scale.x = state.facingRight ? 1 : -1;
  const occupied = !!state.occupied;
  const flashing = (state.muzzleFlash ?? 0) > 0;
  const hit = (state.hitFlash ?? 0) > 0;
  const hp = state.hp ?? state.hpMax ?? 8;

  // light blink while invincible
  const blink = !!state.invincible && Math.floor(state.tMs / 120) % 2 === 0;
  const opacity = blink ? 0.62 : 1;
  const bandShift = occupied ? RENDER_BAND.vehicleFront - RENDER_BAND.vehicle : 0;
  for (const name of Object.keys(parts)) {
    const sprite = parts[name] as SpriteMesh;
    const mat = sprite.material as THREE.MeshBasicMaterial;
    if (mat.opacity !== opacity) {
      mat.opacity = opacity;
      mat.transparent = true;
    }
    sprite.renderOrder = bandOrder(RENDER_BAND.vehicle, PART_ORDER[name] ?? 0) + bandShift;
  }

  // rolling treads driven by vx
  const tracks = parts.tracks as SpriteMesh;
  if (Math.abs(state.vx) > 0.05) {
    local.trackPx = (local.trackPx ?? 0) + (Math.abs(state.vx) * PX_PER_UNIT * dt) / 1000;
    tracks.setFrame(hit ? 'rollh' : 'roll', Math.floor(local.trackPx));
  } else {
    tracks.setFrame(hit ? 'stillh' : 'still', 0);
  }

  // damage look: cracks/scorch at hp <= 5, broken plate at hp <= 2
  const dmg = hp <= 2 ? 'crit' : hp <= 5 ? 'dmg' : 'ok';
  const dmgHit = dmg + 'h';
  (parts.hull as SpriteMesh).setFrame(hit ? dmgHit : dmg, 0);
  (parts.shell as SpriteMesh).setFrame(hit ? dmgHit : dmg, 0);

  // head / cannon: forward or straight up, with recoil on a shot
  const head = parts.head as SpriteMesh;
  const headAnim = state.aimUp ? 'up' : 'forward';
  head.setFrame(hit ? headAnim + 'h' : headAnim, 0);
  // only the cannon kicks the head back; the hull gun fires far too often for that
  const cannon = state.weapon === 'rocket';
  if (flashing && cannon && !local.recoilFired) {
    local.recoilAmt = 0.3;
    local.recoilFired = 1;
  }
  if (!flashing || !cannon) local.recoilFired = 0;
  if ((local.recoilAmt ?? 0) > 0) local.recoilAmt = Math.max(0, local.recoilAmt - dt * 0.0012);
  const recoil = local.recoilAmt ?? 0;
  head.position.x = state.aimUp ? 0 : -recoil;
  head.position.y = state.aimUp ? -recoil : 0;

  // muzzle flash: the cannon mouth, or the hull gun
  const flash = parts.flash as SpriteMesh;
  if (flashing) {
    local.flashT = (local.flashT ?? 0) + dt;
    flash.visible = true;
    const total = state.flashMs ?? 80;
    const fi = Math.min(2, Math.floor((local.flashT ?? 0) / Math.max(1, total / 3)));
    flash.setFrame('flash', fi);
    flash.scale.setScalar(cannon ? 1.3 : 0.7);
    if (state.aimUp) flash.position.set(VEHICLE_UP_MUZZLE_DX, VEHICLE_UP_MUZZLE_Y + 0.2, 0);
    else if (cannon) flash.position.set(3.3, 1.4, 0);
    else flash.position.set(2.45, 0.9, 0);
  } else {
    local.flashT = 0;
    flash.visible = false;
  }

  // damage smoke / flame flicker at hp <= 2
  const fx = parts.fx as SpriteMesh;
  fx.visible = hp <= 2;
  if (fx.visible) fx.setFrame('burn', Math.floor(state.tMs / 110));

  // empty tank: open hatch with a small bobbing gold up-arrow
  const arrow = parts.arrow as SpriteMesh;
  arrow.visible = !occupied;
  if (arrow.visible) {
    arrow.position.x = VEHICLE_HEAD_DX;
    arrow.position.y = 3.35 + Math.sin(state.tMs / 200) * 0.12;
  }
}

export function createVehicleMesh(): THREE.Group {
  const group = new THREE.Group();
  const tracks = partSprite('vehicle-tracks', buildVehicleTrackFrames);
  const hull = partSprite('vehicle-hull', buildVehicleHullFrames);
  const shell = partSprite('vehicle-shell', buildVehicleShellFrames);
  const head = partSprite('vehicle-head', buildVehicleHeadFrames);
  const fx = partSprite('vehicle-fx', buildVehicleFxFrames);
  const arrow = partSprite('vehicle-arrow', buildVehicleArrowFrames);
  const flash = partSprite('vehicle-flash', buildVehicleFlashFrames, { anchorX: 0.5, anchorY: 0.5 });
  flash.visible = false;
  fx.visible = false;
  const list: [string, SpriteMesh][] = [
    ['tracks', tracks], ['hull', hull], ['shell', shell], ['head', head],
    ['fx', fx], ['arrow', arrow], ['flash', flash],
  ];
  const parts: AnimatedParts = {};
  for (const [name, sprite] of list) {
    sprite.renderOrder = bandOrder(RENDER_BAND.vehicle, PART_ORDER[name]);
    parts[name] = sprite;
    group.add(sprite);
  }
  group.position.z = 15;
  group.userData.parts = parts;
  group.userData.animate = animateVehicle as AnimateFn;
  return group;
}
