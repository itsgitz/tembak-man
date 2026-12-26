import type { Entity, EntityType } from '../types.js';
import type { BlastDef, WeaponId } from '../weapons.js';
import { nextEntityId } from './ids.js';

/** Top edge of the visible play area (view runs y -2..13). */
export const VIEW_TOP = 13;

export function createBullet(
  type: 'bullet-player' | 'bullet-enemy',
  x: number, y: number,
  vx: number, vy: number,
  w = 0.4, h = 0.15,
  extra: { damage?: number; weapon?: WeaponId; range?: number; blast?: BlastDef } = {},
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
    range: extra.range,
    blast: extra.blast,
    travelled: 0,

    update(dt: number): void {
      const step = Math.hypot(this.vx, this.vy) * (dt / 1000);
      this.x += this.vx * (dt / 1000);
      this.y += this.vy * (dt / 1000);
      this.travelled = (this.travelled ?? 0) + step;

      // a ranged bullet (shotgun pellet) ends after its range
      if (this.range !== undefined && this.travelled >= this.range) this.alive = false;

      // cull off-screen bullets: past the side, below the pit, or above the top of the view
      if (Math.abs(this.x) > 500 || this.y < -10 || this.y > VIEW_TOP) this.alive = false;
    },
  };
}
