import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { Pix, RAMPS } from '../pixel/pix.js';
import { bakeSheet, createSprite } from '../pixel/sprite.js';
import type { SpriteMesh } from '../pixel/sprite.js';
import type { AnimatedParts, AnimState, AnimLocal, AnimateFn } from './types.js';

// 12x12 enemy grenade: dark red body, gunmetal cap, a light on top that blinks. Not the hero's olive grenade.

const BODY = [0x2a050a, 0x4a0c12, 0x6a1a1e, 0x8a2c28, 0xa84438] as const;
const GROOVE = 0x1a0306;
const BLINK_MS = 110;
const SPIN_RAD_PER_S = 7;

function frame(lit: boolean): Pix {
  const p = new Pix(12, 12);
  p.ellipse(6, 7, 4.3, 4.2, BODY, { dither: false });
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const dx = (x + 0.5 - 6) / 4.3;
      const dy = (y + 0.5 - 7) / 4.2;
      if (dx * dx + dy * dy > 0.85) continue;
      if (x % 3 === 0) p.px(x, y, GROOVE);
    }
  }
  p.rect(5, 2, 2, 2, RAMPS.gunmetal[2]);
  p.rect(4, 3, 4, 1, RAMPS.gunmetal[3]);
  if (lit) {
    p.px(7, 0, 0xffe060);
    p.px(8, 0, 0xff3030);
    p.px(7, 1, 0xff3030);
  } else {
    p.px(7, 0, 0x5a0a0a);
  }
  return p.outline(0x120c14);
}

export function buildEnemyGrenadeFrames(): Record<string, Pix[]> {
  return { idle: [frame(true), frame(false)] };
}

function animateEnemyGrenade(
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
): void {
  local.spin = (local.spin ?? 0) + SPIN_RAD_PER_S * (dt / 1000);
  root.rotation.z = -local.spin;
  (parts.sprite as SpriteMesh).setFrame('idle', Math.floor(state.tMs / BLINK_MS) % 2);
}

export function createEnemyGrenadeMesh(): THREE.Group {
  const sheet = bakeSheet('enemy-grenade', buildEnemyGrenadeFrames);
  const group = new THREE.Group();
  const sprite = createSprite(sheet, { anchorX: 0.5, anchorY: 0.5 });
  sprite.renderOrder = bandOrder(RENDER_BAND.grenade);
  sprite.setFrame('idle', 0);
  group.add(sprite);
  group.position.z = 16;

  const parts: AnimatedParts = { sprite };
  group.userData.parts = parts;
  group.userData.animate = animateEnemyGrenade as AnimateFn;
  return group;
}
