import type { Entity } from '../types.js';
import { nextEntityId } from './ids.js';

// KURA: the armoured turtle tank the hero can drive. Pure data: no svelte, no three.
// While empty it is static. While driven the player entity carries the hitbox; the vehicle copies it.

export const VEHICLE_NAME = 'KURA';
export const VEHICLE_W = 3.6;
export const VEHICLE_H = 2.2;
export const VEHICLE_HP = 8;
export const VEHICLE_SHELLS = 12;
/** Height above the tank bottom where bullets leave the raised turret head in aim-up mode. */
export const VEHICLE_UP_MUZZLE_Y = 3.3;
/** Distance of the raised muzzle in front of the tank centre. */
export const VEHICLE_UP_MUZZLE_DX = 0.9;

export interface VehicleEntity extends Entity {
  type: 'vehicle';
  hp: number;
  hpMax: number;
  shells: number;
  occupied: boolean;
  facingRight: boolean;
  muzzleFlash: number;
  flashMs: number;
  aimUp: boolean;
  onGround: boolean;
  /** Machine gun cooldown, ms. */
  mgCooldown: number;
  /** Cannon cooldown, ms. */
  cannonCooldown: number;
  /** Ms before getting out protects the hero again. Stops endless protection by hopping in and out. */
  exitGuardMs: number;
}

export function createVehicle(x: number, y: number): VehicleEntity {
  return {
    id: nextEntityId(),
    type: 'vehicle',
    x, y,
    vx: 0, vy: 0,
    w: VEHICLE_W,
    h: VEHICLE_H,
    alive: true,
    mesh: null,
    hp: VEHICLE_HP,
    hpMax: VEHICLE_HP,
    shells: VEHICLE_SHELLS,
    occupied: false,
    facingRight: true,
    muzzleFlash: 0,
    flashMs: 0,
    aimUp: false,
    onGround: false,
    mgCooldown: 0,
    cannonCooldown: 0,
    exitGuardMs: 0,
    update(dt) { if (this.exitGuardMs > 0) this.exitGuardMs -= dt; },
  };
}
