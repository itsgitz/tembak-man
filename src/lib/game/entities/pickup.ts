import type { Entity } from '../types.js';
import type { WeaponId } from '../weapons.js';
import { nextEntityId } from './ids.js';

/** Crate hitbox size in world units. */
export const PICKUP_W = 1.4;
export const PICKUP_H = 1.2;

/** A weapon crate that stands on `y` (the top of the ground or platform under it). Static. */
export function createPickup(x: number, y: number, weapon: WeaponId): Entity {
  return {
    id: nextEntityId(),
    type: 'pickup',
    weapon,
    x, y,
    vx: 0, vy: 0,
    w: PICKUP_W, h: PICKUP_H,
    alive: true,
    mesh: null,
    update() {},
  };
}
