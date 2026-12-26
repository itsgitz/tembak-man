import type { Entity } from '../types.js';

/** Entity types a rocket blast can hurt. The hero and terrain are never hurt by a blast. */
const BLAST_VICTIM_TYPES: ReadonlySet<Entity['type']> = new Set(['enemy-soldier', 'enemy-turret', 'enemy-drone', 'boss']);

/**
 * Distance from a point to the nearest point of an entity's hitbox (0 when the point is inside).
 * Distance is to the edge, so a large target counts from its nearest side.
 */
export function distanceToHitbox(px: number, py: number, e: Entity): number {
  const nx = Math.min(Math.max(px, e.x), e.x + e.w);
  const ny = Math.min(Math.max(py, e.y), e.y + e.h);
  return Math.hypot(px - nx, py - ny);
}

/** Live enemies and bosses whose hitbox is within radius of the blast centre. Pure: no kills, no events. */
export function blastVictims(entities: Entity[], cx: number, cy: number, radius: number): Entity[] {
  const out: Entity[] = [];
  for (const e of entities) {
    if (!e.alive || !BLAST_VICTIM_TYPES.has(e.type)) continue;
    if (distanceToHitbox(cx, cy, e) <= radius) out.push(e);
  }
  return out;
}
