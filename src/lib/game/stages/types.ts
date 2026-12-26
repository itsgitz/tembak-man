import type { EntityType } from '../types.js';
import type { BossKind } from '../bosses.js';
import type { MidBossKind } from '../mid-bosses.js';
import type { WeaponId } from '../weapons.js';
import type { Reward } from '../rewards.js';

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
  /** Top of the ground or platform a ground enemy stands on. Missing means the ground (1). */
  y?: number;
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

/** Mid-boss that blocks the way in the middle of a stage. */
export interface MidBossSpawn {
  kind: MidBossKind;
  /** camera X that triggers the mid-boss arena and fight. */
  triggerX: number;
  spawnX: number;
  spawnY: number;
  /** HP override. Defaults to the kind's hp in mid-bosses.ts. */
  hp?: number;
}

/** A weapon crate. x is its left edge, y the top of the ground or platform it stands on. */
export interface PickupSpawn {
  x: number;
  y: number;
  weapon: WeaponId;
}

/** A tied prisoner. x is its left edge, y the top of the ground or platform it stands on. */
export interface PrisonerSpawn {
  x: number;
  y: number;
  reward: Reward;
}

export interface VehicleSpawn {
  x: number;
  y: number;
}

export type StageTheme = 'jungle' | 'industrial' | 'snow';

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
  /** Tied prisoners to rescue. Each stage has at least three. */
  prisoners: PrisonerSpawn[];
  /** Drivable tanks in the level. May be absent. */
  vehicles?: VehicleSpawn[];
  midBoss: MidBossSpawn;
  bossTrigger: BossTrigger;
  endGate: EndGate;
  bossHp: number;
}
