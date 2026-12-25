import type { GameEvent } from './events.js';
import type { HeroId } from './heroes.js';
import type { BossKind } from './bosses.js';

export type EntityType =
  | 'player'
  | 'enemy-soldier'
  | 'enemy-turret'
  | 'enemy-drone'
  | 'bullet-player'
  | 'bullet-enemy'
  | 'grenade'
  | 'boss'
  | 'terrain'
  | 'end-gate';

export interface Entity {
  id: number;
  type: EntityType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  alive: boolean;
  mesh: unknown;
  update(dt: number, world: World): void;
  // render hints (optional — consumed only by the render layer)
  onGround?: boolean;
  facingRight?: boolean;
  muzzleFlash?: number;
  phase?: number;
  invincible?: boolean;
  terrainKind?: 'ground' | 'platform';
  aimAngle?: number;
  telegraph?: boolean;
  alert?: boolean;
  aimUp?: boolean;
  /** Which hero this player is drawn as. Gameplay is the same for every hero. */
  hero?: HeroId;
  /** Which boss this entity is drawn as. */
  bossKind?: BossKind;
}

export interface ActionMap {
  left: boolean;
  right: boolean;
  jump: boolean;
  shoot: boolean;
  grenade: boolean;
  /** Held: aim the gun straight up. Never cleared by consumeEdges. Optional so older test worlds still type-check. */
  up?: boolean;
}

export interface World {
  entities: Entity[];
  actions: ActionMap;
  spawn(template: Partial<Entity> & { type: EntityType }): void;
  kill(entity: Entity): void;
  emit(event: GameEvent): void;
  camera: { x: number };
}

/** 'select' is the hero choice screen, opened from the title. */
export type Screen = 'menu' | 'select' | 'playing' | 'stage-clear' | 'game-over' | 'victory';
