import type { Entity } from '../types.js';
import { nextEntityId } from './ids.js';

const GRAVITY = 20;
const FUSE = 2000; // ms
const SPLASH_RADIUS = 3;
/** Top surface of flat ground (ground segments use y=0, height=1). */
export const GROUND_TOP = 1;

export interface GrenadeEntity extends Entity {
  type: 'grenade';
  fuse: number;
  /** True in the tick its fuse ends. processCollisions resolves the blast and kills it. */
  detonate: boolean;
  exploded: boolean;
}

export function createGrenade(x: number, y: number, vx: number, vy: number): GrenadeEntity {
  return {
    id: nextEntityId(),
    type: 'grenade',
    x, y,
    vx, vy,
    w: 0.4, h: 0.4,
    alive: true,
    mesh: null,
    fuse: FUSE,
    detonate: false,
    exploded: false,

    update(dt: number, _world: any): void {
      if (this.detonate) return;
      this.fuse -= dt;
      this.vy -= GRAVITY * (dt / 1000);
      this.x += this.vx * (dt / 1000);
      this.y += this.vy * (dt / 1000);

      // bounce off the ground top (y = GROUND_TOP), never below it
      if (this.y <= GROUND_TOP) { this.y = GROUND_TOP; this.vy = Math.abs(this.vy) * 0.4; this.vx *= 0.8; }

      if (this.fuse <= 0 && !this.exploded) {
        this.exploded = true;
        this.detonate = true;
      }
    },
  };
}

export const GRENADE_SPLASH_RADIUS = SPLASH_RADIUS;
