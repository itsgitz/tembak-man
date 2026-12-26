// Knife at close range. Pure game-core code: no svelte, no three.
// The shoot button swings the knife when a ground enemy is right in front of the hero.

import type { Entity } from '../types.js';

/** Gap in units from the hero's front edge to the enemy's near edge that the knife reaches. */
export const KNIFE_RANGE = 1.8;
/** Length of one swing in ms. The swing animation and the gun pause run for this long. */
export const KNIFE_MS = 210;
/** Time in ms before the next swing can start. */
export const KNIFE_COOLDOWN_MS = 300;
/** A knife kill is worth this many times the enemy's normal points. */
export const KNIFE_POINTS_FACTOR = 2;

const KNIFE_TARGETS: ReadonlySet<Entity['type']> = new Set(['enemy-soldier', 'enemy-turret']);

/**
 * Ground enemies the knife can hit from the hero's current position. An enemy counts when its
 * vertical span overlaps the hero's, it is on the facing side, and its near edge is within KNIFE_RANGE.
 * An enemy that overlaps the hero's body is in front. An enemy fully behind the hero is not.
 */
export function knifeVictims(player: Entity, entities: readonly Entity[]): Entity[] {
  const facingRight = player.facingRight ?? true;
  const victims: Entity[] = [];
  for (const e of entities) {
    if (!e.alive || !KNIFE_TARGETS.has(e.type)) continue;
    // vertical overlap with the hero
    if (!(e.y < player.y + player.h && e.y + e.h > player.y)) continue;
    if (facingRight) {
      const frontEdge = player.x + player.w;
      if (e.x + e.w <= player.x) continue; // fully behind
      if (e.x - frontEdge > KNIFE_RANGE) continue; // too far in front
    } else {
      const frontEdge = player.x;
      if (e.x >= player.x + player.w) continue; // fully behind (its near edge is right of the hero)
      if (frontEdge - (e.x + e.w) > KNIFE_RANGE) continue;
    }
    victims.push(e);
  }
  return victims;
}
