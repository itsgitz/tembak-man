import type { EntityType } from '../types.js';
import type { BossKind } from '../bosses.js';
import type { WeaponId } from '../weapons.js';

export interface GroundSegment {
  x: number;
  width: number;
  y: number;
  height: number;
}

export interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BackgroundLayer {
  zDepth: number;
  parallaxFactor: number;
  color: number;
}

export type Formation = 'line' | 'spread' | 'staggered';

export interface SpawnEntry {
  x: number;
  type: EntityType;
  count: number;
  formation: Formation;
  patrolRange?: number;
  altitude?: number;
}

export interface BossTrigger {
  x: number;
  lockCamera: boolean;
  bossSpawnX: number;
  bossSpawnY: number;
}

export interface EndGate {
  x: number;
  type: 'reach' | 'boss-cleared';
}

/** A weapon crate. x is its left edge, y the top of the ground or platform it stands on. */
export interface PickupSpawn {
  x: number;
  y: number;
  weapon: WeaponId;
}

export type StageTheme = 'jungle' | 'industrial';

export interface StageConfig {
  id: number;
  name: string;
  theme: StageTheme;
  /** Bosses for this stage. One is picked at random when the stage starts. Never empty. */
  bosses: readonly BossKind[];
  length: number;
  cameraMinX: number;
  cameraMaxX: number;
  ground: GroundSegment[];
  platforms: Platform[];
  background: BackgroundLayer[];
  spawns: SpawnEntry[];
  /** Weapon crates in the level. May be empty. */
  pickups: PickupSpawn[];
  bossTrigger: BossTrigger;
  endGate: EndGate;
  bossHp: number;
}
