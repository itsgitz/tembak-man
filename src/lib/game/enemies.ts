// One place that lists the regular enemies. Collision, knife, grenade, blast, scoring and the renderer
// read these sets, so a new enemy is one entry here plus its entity, its mesh and its spawn case.
// Pure data: no svelte, no three. The boss is not a regular enemy.

import type { EntityType } from './types.js';

export type EnemyType = Extract<EntityType, `enemy-${string}`>;

interface EnemyInfo {
  /** Points for a normal kill. */
  points: number;
  /** Stands on the ground: the knife reaches it. */
  ground: boolean;
  /** Which death burst it uses. */
  death: 'soldier' | 'turret' | 'drone';
  /** A driven tank kills it on contact with no armour cost, even with the shield up. */
  crushable: boolean;
}

export const ENEMIES: Readonly<Record<EnemyType, EnemyInfo>> = {
  'enemy-soldier': { points: 100, ground: true, death: 'soldier', crushable: true },
  'enemy-turret': { points: 200, ground: true, death: 'turret', crushable: false },
  'enemy-drone': { points: 150, ground: false, death: 'drone', crushable: false },
  'enemy-shield': { points: 300, ground: true, death: 'soldier', crushable: true },
  'enemy-thrower': { points: 200, ground: true, death: 'soldier', crushable: true },
};

export const ENEMY_TYPES = Object.keys(ENEMIES) as EnemyType[];

export function isEnemy(type: EntityType): type is EnemyType {
  return type in ENEMIES;
}

export function isGroundEnemy(type: EntityType): boolean {
  return isEnemy(type) && ENEMIES[type].ground;
}
