import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn, DieFn } from './types.js';
import { bakeSheet, createSprite, PX_PER_UNIT, type SpriteMesh } from '../pixel/sprite.js';
import type { Pix } from '../pixel/pix.js';
import {
  BARREL_BREECH,
  BARREL_FH,
  BARREL_FW,
  FLASH_REACH_PX,
  TURRET_BREECH,
  TURRET_DOME_PIVOT_Y,
  TURRET_FH,
  buildTurretBagsFrames,
  buildTurretBarrelFrames,
  buildTurretDomeFrames,
  buildTurretFlashFrames,
  buildTurretGlowFrames,
} from './turret-frames.js';

// Pixel-art gun turret. Presentation only (render/). Hitbox 1.2 units square.
// Group origin = hitbox bottom-centre = ground line. The root never flips; only the barrel aims.

const DIE_MS = 350;
const BLINK_MS = 120;
const FLASH_MS_PER_FRAME = 45;
const LAMP_MS_PER_FRAME = 110;
const RECOIL_UNITS = 0.14;
const RECOIL_PER_MS = 0.0012;
const DIE_TILT = -0.35;
const DIE_DROOP = -0.5;

/** Dome group origin, in root units (ground at 0). */
const DOME_Y = (TURRET_FH - TURRET_DOME_PIVOT_Y) / PX_PER_UNIT;
/** Breech pivot relative to the dome group origin. */
const BREECH_Y = (TURRET_DOME_PIVOT_Y - TURRET_BREECH.y) / PX_PER_UNIT;
/** Flash centre relative to the breech pivot. */
const FLASH_X = FLASH_REACH_PX / PX_PER_UNIT;

function spriteAt(key: string, build: () => Record<string, Pix[]>, order: number, opts: { anchorX?: number; anchorY?: number } = {}): SpriteMesh {
  const s = createSprite(bakeSheet(key, build), opts);
  s.renderOrder = bandOrder(RENDER_BAND.turret, order);
  return s;
}

function animateTurret(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  const hit = (state.hitFlash ?? 0) > 0;
  (parts.bags as SpriteMesh).setFrame(hit ? 'hit' : 'idle', 0);
  (parts.dome as SpriteMesh).setFrame(hit ? 'hit' : 'idle', 0);

  // lamp and slit: steady when idle, pulsing red while charging a shot
  const glow = parts.glow as SpriteMesh;
  if (state.telegraph) glow.setFrame(hit ? 'hotH' : 'hot', Math.floor(state.tMs / LAMP_MS_PER_FRAME));
  else glow.setFrame(hit ? 'idleH' : 'idle', 0);

  // barrel aims at the absolute angle. Left-facing aims mirror the barrel's local y so its
  // brake and ports stay on the top side instead of looking upside down.
  const aim = state.aimAngle ?? 0;
  const barrelPivot = parts.barrelPivot;
  barrelPivot.rotation.z = aim;
  (parts.barrel as THREE.Object3D).scale.y = Math.cos(aim) < 0 ? -1 : 1;

  // recoil along the barrel axis on each shot
  const flashing = (state.muzzleFlash ?? 0) > 0;
  if (flashing && !local.recoilFired) {
    local.recoil = RECOIL_UNITS;
    local.recoilFired = 1;
  }
  if (!flashing) local.recoilFired = 0;
  if ((local.recoil ?? 0) > 0) local.recoil = Math.max(0, (local.recoil ?? 0) - dt * RECOIL_PER_MS);
  const r = local.recoil ?? 0;
  barrelPivot.position.x = -Math.cos(aim) * r;
  barrelPivot.position.y = BREECH_Y - Math.sin(aim) * r;

  // muzzle star
  const flash = parts.flash as SpriteMesh;
  if (flashing) {
    local.flashT = (local.flashT ?? 0) + dt;
    flash.visible = true;
    flash.setFrame('flash', Math.min(2, Math.floor(local.flashT / FLASH_MS_PER_FRAME)));
  } else {
    local.flashT = 0;
    flash.visible = false;
  }
}

function dieTurret(
  root: THREE.Object3D,
  parts: AnimatedParts,
  tMs: number,
  local: AnimLocal,
): void {
  if (!local.dieInit) {
    local.dieInit = 1;
    local.baseX = root.position.x;
    local.baseY = root.position.y;
    local.baseAim = parts.barrelPivot.rotation.z;
  }
  root.position.x = local.baseX ?? 0;
  root.position.y = local.baseY ?? 0;

  const k = Math.min(1, tMs / DIE_MS);

  // scorched dome leans over; the barrel droops below its aim
  (parts.dome as SpriteMesh).setFrame('scorch', 0);
  (parts.glow as THREE.Object3D).visible = false;
  (parts.flash as THREE.Object3D).visible = false;
  parts.domeGroup.rotation.z = DIE_TILT * k;
  const base = local.baseAim ?? 0;
  const rel = base + (DIE_DROOP - base) * k;
  parts.barrelPivot.rotation.z = rel;
  const worldAim = DIE_TILT * k + rel;
  (parts.barrel as THREE.Object3D).scale.y = Math.cos(worldAim) < 0 ? -1 : 1;

  // blink out over the last BLINK_MS
  if (tMs >= DIE_MS) root.visible = false;
  else if (tMs >= DIE_MS - BLINK_MS) root.visible = Math.floor(tMs / 40) % 2 === 0;
}

export function createTurretMesh(): THREE.Group {
  const group = new THREE.Group();

  // sandbag ring: root-anchored, bottom edge on the ground
  const bags = spriteAt('turret-bags', buildTurretBagsFrames, 2);

  // dome group: origin at the dome base pivot, so tilt rotates about the base
  const domeGroup = new THREE.Group();
  domeGroup.position.set(0, DOME_Y, 0);
  const pivotAnchor = { anchorY: TURRET_DOME_PIVOT_Y / TURRET_FH };
  const dome = spriteAt('turret-dome', buildTurretDomeFrames, 1, pivotAnchor);
  const glow = spriteAt('turret-glow', buildTurretGlowFrames, 3, pivotAnchor);

  // barrel pivot at the breech (dome centre). The barrel sprite is anchored at its breech.
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, BREECH_Y, 0);
  const barrel = spriteAt('turret-barrel', buildTurretBarrelFrames, 4, {
    anchorX: BARREL_BREECH.x / BARREL_FW,
    anchorY: BARREL_BREECH.y / BARREL_FH,
  });
  const flash = spriteAt('turret-flash', buildTurretFlashFrames, 5, { anchorX: 0.5, anchorY: 0.5 });
  flash.position.x = FLASH_X;
  flash.visible = false;
  barrelPivot.add(barrel, flash);

  domeGroup.add(dome, glow, barrelPivot);
  group.add(bags, domeGroup);
  group.position.z = 15;

  const parts: AnimatedParts = { bags, domeGroup, dome, glow, barrelPivot, barrel, flash };
  group.userData.parts = parts;
  group.userData.animate = animateTurret as AnimateFn;
  group.userData.die = dieTurret as DieFn;
  group.userData.dieMs = DIE_MS;
  group.userData.explodeAtStart = true;
  return group;
}
