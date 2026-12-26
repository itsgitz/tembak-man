import type { Entity, World } from '../types.js';

/** Enemies fire from off screen, so enemy bullets live longer. */
export const ENEMY_BULLET_CULL_MARGIN = 16;
/** Least inset of the right fight edge from the screen edge, in world units. */
export const FIGHT_INSET_MIN = 3;
/** Fraction of halfView used as the right fight inset. */
export const FIGHT_INSET_FRACTION = 1 / 3;
/** Distance before the culling edge where a player bullet shrinks to nothing. */
export const BULLET_FADE_UNITS = 1.5;

/** Right-side inset where new enemies enter and hero bullets stop. */
export function fightInset(halfView: number): number {
  return Math.max(FIGHT_INSET_MIN, halfView * FIGHT_INSET_FRACTION);
}

/**
 * Right edge of the fight zone. In a boss or mid-boss arena bullets reach the screen edge;
 * otherwise the edge is inset so new enemies walk into view before they can be hit.
 */
export function fightRightEdge(cameraX: number, halfView: number, arenaActive: boolean): number {
  return arenaActive ? cameraX + halfView : cameraX + halfView - fightInset(halfView);
}

/** True when the entity's whole hitbox is inside the fight zone (no limit without halfView). */
export function inFightZone(e: Entity, world: World): boolean {
  const { x: cameraX, halfView } = world.camera;
  if (halfView === undefined) return true;
  const right = fightRightEdge(cameraX, halfView, !!world.arena);
  const left = cameraX - halfView;
  return e.x + e.w <= right && e.x >= left;
}

/** True when the entity's whole hitbox is inside the screen (no limit without halfView). */
export function isWhollyOnScreen(e: Entity, world: World): boolean {
  const { x: cameraX, halfView } = world.camera;
  if (halfView === undefined) return true;
  return e.x + e.w <= cameraX + halfView && e.x >= cameraX - halfView;
}

/** A player bullet moving left, at least as fast sideways as vertically. Shots upwards are never cut at a side. */
function movingLeftSideways(vx: number, vy: number): boolean {
  return vx < 0 && Math.abs(vx) >= Math.abs(vy);
}

/** A player bullet moving right sets the right zone rule only when it travels at least as fast sideways as vertically. */
function movingRightSideways(vx: number, vy: number): boolean {
  return vx > 0 && Math.abs(vx) >= Math.abs(vy);
}

/** Pure player-bullet cull rule. No options object: called for every bullet every tick. */
export function isPlayerBulletOutOfView(
  x: number, vx: number, vy: number, w: number,
  cameraX: number, halfView: number, arenaActive: boolean,
): boolean {
  if (movingLeftSideways(vx, vy)) return x < cameraX - halfView;
  if (!movingRightSideways(vx, vy)) return false;
  return x + w > fightRightEdge(cameraX, halfView, arenaActive);
}

export interface BulletCullOptions {
  vx?: number;
  vy?: number;
  w?: number;
  arenaActive?: boolean;
}

/** True when a bullet is out of view. Player bullets stop at the fight zone right edge; enemy bullets keep a wide margin. */
export function isBulletOutOfView(
  type: Entity['type'], x: number, cameraX: number, halfView: number,
  opts: BulletCullOptions = {},
): boolean {
  if (type === 'bullet-player') {
    return isPlayerBulletOutOfView(x, opts.vx ?? 0, opts.vy ?? 0, opts.w ?? 0, cameraX, halfView, opts.arenaActive ?? false);
  }
  if (type === 'bullet-enemy') return Math.abs(x - cameraX) > halfView + ENEMY_BULLET_CULL_MARGIN;
  return false;
}

/** Render fade for a player bullet approaching its cull edge: 1 inside, 0 at the edge. */
function bulletFade(x: number, vx: number, vy: number, w: number, cameraX: number, halfView: number, arenaActive: boolean): number {
  let dist: number;
  if (movingRightSideways(vx, vy)) {
    dist = fightRightEdge(cameraX, halfView, arenaActive) - (x + w);
  } else if (movingLeftSideways(vx, vy)) {
    dist = x - (cameraX - halfView);
  } else {
    return 1;
  }
  return Math.max(0, Math.min(1, dist / BULLET_FADE_UNITS));
}

/** Kill every live bullet that is out of view and set the fade hint on player bullets. Does not remove them from the array. */
export function cullBulletsOutOfView(entities: Entity[], cameraX: number, halfView: number, arenaActive = false): void {
  for (const e of entities) {
    if (!e.alive) continue;
    if (e.type === 'bullet-player') {
      e.fade = bulletFade(e.x, e.vx, e.vy, e.w, cameraX, halfView, arenaActive);
      if (isPlayerBulletOutOfView(e.x, e.vx, e.vy, e.w, cameraX, halfView, arenaActive)) e.alive = false;
    } else if (isBulletOutOfView(e.type, e.x, cameraX, halfView)) {
      e.alive = false;
    }
  }
}

/** Regular enemies that must stay inside the fight zone to start an attack. */
const FIGHT_ZONE_ATTACKERS = new Set<Entity['type']>(['enemy-soldier', 'enemy-turret', 'enemy-drone', 'enemy-thrower']);

/**
 * True when an enemy may start an attack. Regular attackers must be wholly inside the fight zone, the same
 * rule that lets the hero's bullets hurt them. Others need their centre inside the view. A world without a
 * known view width has no limit.
 */
export function isOnScreen(e: Entity, world: World): boolean {
  if (FIGHT_ZONE_ATTACKERS.has(e.type)) return inFightZone(e, world);
  const { x, halfView = Infinity } = world.camera;
  return Math.abs(e.x + e.w / 2 - x) <= halfView;
}
