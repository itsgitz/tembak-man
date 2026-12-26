// Where the hero returns after a pit fall. Pure game-core code: no svelte, no three.

import type { GroundSegment } from '../stages/types.js';

/** Invincibility given to a hero who respawns after a pit fall, so an enemy at the edge cannot hit at once. */
export const RESPAWN_INVINCIBILITY_MS = 2000;

/**
 * Respawn x for a pit death: the ground segment with the greatest right edge at or before the
 * hero's centre x at death (the ground just before the pit). A platform in a pit is not ground.
 * Returns 5 when no ground segment qualifies.
 */
export function pitRespawnX(ground: readonly GroundSegment[], deathX: number, heroW: number): number {
  let best: GroundSegment | null = null;
  for (const g of ground) {
    const right = g.x + g.width;
    if (right <= deathX && (!best || right > best.x + best.width)) best = g;
  }
  if (!best) return 5;
  const right = best.x + best.width;
  return Math.max(best.x + 1, right - 4 - heroW);
}
