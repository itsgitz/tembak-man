// Riot shield rule: a bullet from the front is stopped. Judged by the bullet's direction, never by position.
// Pure game-core code: no svelte, no three.

import type { Entity } from '../types.js';

/**
 * True when the shield stops this bullet. The shield must be up, the bullet must be a plain
 * (non-rocket) shot that flies mostly sideways, and it must fly toward the soldier's front.
 * A bullet from above, below or behind passes.
 */
export function shieldBlocks(enemy: Entity, bullet: Entity): boolean {
  if (enemy.type !== 'enemy-shield' || !enemy.shieldUp) return false;
  if (bullet.blast) return false;
  if (!(Math.abs(bullet.vx) > Math.abs(bullet.vy))) return false;
  const facingRight = enemy.facingRight ?? true;
  return (facingRight && bullet.vx < 0) || (!facingRight && bullet.vx > 0);
}

/** Where the bullet meets the shield: the front face of the shield, at the bullet's height. */
export function shieldContact(enemy: Entity, bullet: Entity): { x: number; y: number } {
  const facingRight = enemy.facingRight ?? true;
  const x = facingRight ? enemy.x + enemy.w : enemy.x;
  const y = Math.min(enemy.y + enemy.h, Math.max(enemy.y, bullet.y + bullet.h / 2));
  return { x, y };
}
