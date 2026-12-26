/** Gap, in world units, between the hero and a boss-arena wall. */
export const ARENA_WALL_MARGIN = 3;
/** Half width of the boss arena, in world units. The arena is 2 × ARENA_HALF wide. */
export const ARENA_HALF = 22;
/** Half width of a mid-boss arena, in world units. */
export const MID_ARENA_HALF = 17;

export interface Arena {
  left: number;
  right: number;
}

/**
 * Arena bounds at boss trigger time. Built around the boss spawn, but it always includes the
 * player so the player is never pushed out of the arena in the first frame.
 */
export function createArena(bossSpawnX: number, playerX: number, half = ARENA_HALF): Arena {
  return {
    left: Math.min(bossSpawnX - half, playerX),
    right: bossSpawnX + half,
  };
}

/**
 * Clamp a camera centre so the view stays inside [min, max]. If the range is narrower than the
 * view, the camera centres on the range. Works for any halfView (narrow or very wide views).
 */
export function clampCameraCentre(target: number, halfView: number, min: number, max: number): number {
  const lo = min + halfView;
  const hi = max - halfView;
  if (hi < lo) return (min + max) / 2;
  return Math.max(lo, Math.min(hi, target));
}

/** Clamp a left edge x so an entity of width w stays inside [min, max]. */
export function clampX(x: number, w: number, min: number, max: number): number {
  const hi = max - w;
  if (hi < min) return min;
  return Math.max(min, Math.min(hi, x));
}

/** Boss hitbox width (boss.ts). */
export const BOSS_W = 4;

/** Boss spawn x: just past the right screen edge, never on screen, and inside the arena. */
export function bossSpawnInArena(bossSpawnX: number, cameraX: number, halfView: number, arena: Arena, width = BOSS_W): number {
  return clampX(Math.max(bossSpawnX, cameraX + halfView + 1), width, arena.left, arena.right);
}
