import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { Pix, RAMPS } from '../pixel/pix.js';
import { bakeSheet, createSprite } from '../pixel/sprite.js';
import type { SpriteMesh } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';

// 12x12 pineapple grenade: olive body with grooves, gunmetal lever, blinking fuse spark.
// Spins in proportion to horizontal speed.

const GROOVE = RAMPS.olivePaint[0];
const FUSE_BLINK_MS = 110;

function frame(sparkOn: boolean): Pix {
  const p = new Pix(12, 12);
  // body: shaded olive sphere, grooves drawn on the inside
  p.ellipse(6, 7, 4.3, 4.2, RAMPS.olivePaint, { dither: false });
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const dx = (x + 0.5 - 6) / 4.3;
      const dy = (y + 0.5 - 7) / 4.2;
      if (dx * dx + dy * dy > 0.85) continue;
      if (x % 3 === 0) p.px(x, y, GROOVE);
    }
  }
  // neck, cap and lever
  p.rect(5, 2, 2, 2, RAMPS.gunmetal[2]);
  p.rect(4, 3, 4, 1, RAMPS.gunmetal[3]);
  p.px(7, 1, RAMPS.gunmetal[4]);
  p.px(8, 0, RAMPS.gunmetal[4]);
  p.px(9, 0, RAMPS.gunmetal[3]);
  // fuse spark: bright on one frame, dim ember on the other
  if (sparkOn) {
    p.px(9, 1, 0xfff4c0);
    p.px(10, 0, 0xffd040);
    p.px(10, 1, 0xffa020);
    p.px(9, 2, 0xffd040);
  } else {
    p.px(9, 1, 0x8a3a1a);
  }
  return p.outline(0x120c14);
}

export function buildGrenadeFrames(): Record<string, Pix[]> {
  return { idle: [frame(true), frame(false)] };
}

const SHEET_KEY = 'grenade';

function animateGrenade(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  // spin rate follows horizontal speed; tumbles a little even when still
  local.spin = (local.spin ?? 0) + (state.vx * 2 + 4) * (dt / 1000);
  root.rotation.z = -local.spin;
  (parts.sprite as SpriteMesh).setFrame('idle', Math.floor(state.tMs / FUSE_BLINK_MS) % 2);
}

export function createGrenadeMesh(): THREE.Group {
  const sheet = bakeSheet(SHEET_KEY, buildGrenadeFrames);
  const group = new THREE.Group();
  const sprite = createSprite(sheet, { anchorX: 0.5, anchorY: 0.5 });
  sprite.renderOrder = bandOrder(RENDER_BAND.grenade);
  sprite.setFrame('idle', 0);
  group.add(sprite);
  group.position.z = 16;

  const parts: AnimatedParts = { sprite };
  group.userData.parts = parts;
  group.userData.animate = animateGrenade as AnimateFn;
  return group;
}
