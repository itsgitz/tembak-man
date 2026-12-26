// The grenade a thrower lobs at the hero. Pure game-core code: no svelte, no three.
// It flies through platforms and explodes where it meets the hero's feet while falling.

import type { Entity, World } from '../types.js';
import { nextEntityId } from './ids.js';

/** Flight time of an enemy grenade, from the throw to the target height. */
export const THROW_FLIGHT_MS = 1100;
/** Gravity on an enemy grenade, in units per second squared. */
export const ENEMY_GRENADE_GRAVITY = 20;
/** Blast reach: distance from the blast centre to the nearest edge of the hero's hitbox. */
export const ENEMY_BLAST_RADIUS = 1.6;
/** Longest an enemy grenade flies if it never falls to its target height. */
const DETONATE_GRACE_MS = 100;
export const ENEMY_GRENADE_W = 0.4;
export const ENEMY_GRENADE_H = 0.4;

export interface EnemyGrenadeEntity extends Entity {
  type: 'grenade-enemy';
  landY: number;
  detonate: boolean;
  ageMs: number;
}

/** A thrown grenade. x and y are the bottom-left corner; its centre is what flies, so `from` is the centre. */
export function createEnemyGrenade(x: number, y: number, vx: number, vy: number, landY: number): EnemyGrenadeEntity {
  return {
    id: nextEntityId(),
    type: 'grenade-enemy',
    x, y,
    vx, vy,
    w: ENEMY_GRENADE_W, h: ENEMY_GRENADE_H,
    alive: true,
    mesh: null,
    landY,
    detonate: false,
    ageMs: 0,
    facingRight: vx >= 0,

    update(dt: number, world: World): void {
      if (this.detonate) return;
      const sec = dt / 1000;
      // trapezoid step: exact for constant gravity, so the landing matches the throw maths
      const vyNext = this.vy - ENEMY_GRENADE_GRAVITY * sec;
      this.y += ((this.vy + vyNext) / 2) * sec;
      this.vy = vyNext;
      this.x += this.vx * sec;
      this.ageMs += dt;

      const cy = this.y + this.h / 2;
      const landed = this.vy < 0 && cy <= this.landY;
      if (landed || this.ageMs >= THROW_FLIGHT_MS + DETONATE_GRACE_MS) {
        this.detonate = true;
        world.emit({ type: 'explosion', x: this.x + this.w / 2, y: cy, kind: 'grenade' });
      }
    },
  };
}
