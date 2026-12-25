import type { Entity } from '../types.js';

/** Extra margin past the view edge before a player bullet is culled. */
export const PLAYER_BULLET_CULL_MARGIN = 2;
/** Enemies fire from off screen, so enemy bullets live longer. */
export const ENEMY_BULLET_CULL_MARGIN = 16;

/** True when a bullet is far enough past the view to remove. The rule is a pure function of x. */
export function isBulletOutOfView(type: Entity['type'], x: number, cameraX: number, halfView: number): boolean {
  if (type === 'bullet-player') return Math.abs(x - cameraX) > halfView + PLAYER_BULLET_CULL_MARGIN;
  if (type === 'bullet-enemy') return Math.abs(x - cameraX) > halfView + ENEMY_BULLET_CULL_MARGIN;
  return false;
}

/** Kill every live bullet that is out of view. Does not remove them from the array. */
export function cullBulletsOutOfView(entities: Entity[], cameraX: number, halfView: number): void {
  for (const e of entities) {
    if (e.alive && isBulletOutOfView(e.type, e.x, cameraX, halfView)) e.alive = false;
  }
}
