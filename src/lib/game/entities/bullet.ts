import type { Entity, EntityType } from '../types.js';
import type { WeaponId } from '../weapons.js';
import { nextEntityId } from './ids.js';

/** Top edge of the visible play area (view runs y -2..13). */
export const VIEW_TOP = 13;

export function createBullet(
  type: 'bullet-player' | 'bullet-enemy',
  x: number, y: number,
  vx: number, vy: number,
  w = 0.4, h = 0.15,
  extra: { damage?: number; weapon?: WeaponId } = {},
): Entity {
  return {
    id: nextEntityId(),
    type,
    x, y,
    vx, vy,
    w, h,
    alive: true,
    mesh: null,
    damage: extra.damage,
    weapon: extra.weapon,

    update(dt: number): void {
      this.x += this.vx * (dt / 1000);
      this.y += this.vy * (dt / 1000);

      // cull off-screen bullets: past the side, below the pit, or above the top of the view
      if (Math.abs(this.x) > 500 || this.y < -10 || this.y > VIEW_TOP) this.alive = false;
    },
  };
}
