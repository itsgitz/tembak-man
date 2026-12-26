import type { GameEvent } from './events.js';
import type { HeroId } from './heroes.js';
import type { BossKind } from './bosses.js';
import type { BlastDef, WeaponId } from './weapons.js';
import type { Reward } from './rewards.js';
import type { MidBossKind, MidBossAttack } from './mid-bosses.js';
import type { FlyingBossAttack } from './entities/flying-boss.js';
import type { VehicleEntity } from './entities/vehicle.js';

/** Where a prisoner is in its rescue. */
export type PrisonerState = 'tied' | 'freed' | 'running';

export type EntityType =
  | 'player'
  | 'enemy-soldier'
  | 'enemy-turret'
  | 'enemy-drone'
  | 'enemy-shield'
  | 'enemy-thrower'
  | 'bullet-player'
  | 'bullet-enemy'
  | 'grenade'
  | 'grenade-enemy'
  | 'boss'
  | 'terrain'
  | 'end-gate'
  | 'pickup'
  | 'prisoner'
  | 'vehicle';

/** Shield soldier state (enemy-shield only). */
export type ShieldState = 'idle' | 'walk' | 'windup' | 'bash' | 'recover';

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
  /** Full length of the current muzzle flash in ms (weapon data). muzzleFlash counts down from it. */
  flashMs?: number;
  phase?: number;
  invincible?: boolean;
  terrainKind?: 'ground' | 'platform';
  aimAngle?: number;
  telegraph?: boolean;
  alert?: boolean;
  aimUp?: boolean;
  /** Held down on the ground: the hero is low (player only). */
  crouching?: boolean;
  /** Which hero this player is drawn as. Gameplay is the same for every hero. */
  hero?: HeroId;
  /** Which boss this entity is drawn as. */
  bossKind?: BossKind;
  /** Removed without a kill: the renderer drops the mesh with no death animation or explosion. */
  leftBehind?: boolean;
  /** Which mid-boss this boss entity is drawn as (type stays 'boss'). */
  midBoss?: MidBossKind;
  /** Boss attack currently winding up, running or recovering (mid-boss or flying boss). */
  attack?: MidBossAttack | FlyingBossAttack;
  /** Mid-boss state (render hint). */
  midState?: 'approach' | 'windup' | 'attack' | 'recover';
  /** Damage a player bullet does to a boss. Missing means the default (10). */
  damage?: number;
  /** Weapon a player bullet was fired from, or the weapon a crate gives. */
  weapon?: WeaponId;
  /** Units a player bullet may travel before it disappears (undefined: no limit). */
  range?: number;
  /** Units travelled so far by a player bullet. */
  travelled?: number;
  /** Explodes on contact (rocket). */
  blast?: BlastDef;
  /** Prisoner rescue state (prisoners only). */
  prisonerState?: PrisonerState;
  /** Milliseconds spent in the current prisoner state. */
  stateMs?: number;
  /** What a prisoner gives when freed, or what a dropped item gives when taken. */
  reward?: Reward;
  /** Milliseconds left before a dropped item can be taken. Missing or 0 means it can be taken. */
  armMs?: number;
  /** Milliseconds left in the knife swing (player only). Missing or 0 means no swing. */
  knifeMs?: number;
  /** True in the tick a knife swing lands (player only). processCollisions clears it. */
  knifeStrike?: boolean;
  /** Shield soldier: the riot shield is up (blocks bullets from the front). */
  shieldUp?: boolean;
  /** Shield soldier: current state. */
  shieldState?: ShieldState;
  /** Shield soldier: ms left in the bright flash after a bullet hits the shield. */
  shieldHitMs?: number;
  /** Thrower: ms into the current wind-up (render hint). 0 when not winding up. */
  windupMs?: number;
  /** Thrower: ms left in the follow-through after a throw (render hint). */
  throwMs?: number;
  /** Enemy grenade: top of its target (the hero's feet) at the throw. It explodes when it falls to this height. */
  landY?: number;
  /** Enemy grenade: true in the tick it explodes. processCollisions resolves the blast and clears it. */
  detonate?: boolean;
  /** Driven vehicle (player only), for the renderer and collision code. */
  vehicle?: VehicleEntity | null;
  /** Vehicle: true while a hero drives it. */
  occupied?: boolean;
  /** Player bullet render hint: scale 1 to 0 over the last 1.5 units before its cull edge. */
  fade?: number;
}

export interface ActionMap {
  left: boolean;
  right: boolean;
  jump: boolean;
  shoot: boolean;
  grenade: boolean;
  /** Held: aim the gun straight up. Never cleared by consumeEdges. Optional so older test worlds still type-check. */
  up?: boolean;
  /** Held: crouch (only on the ground, and only when not moving vertically). Never cleared by consumeEdges. */
  down: boolean;
}

export interface World {
  entities: Entity[];
  actions: ActionMap;
  spawn(template: Partial<Entity> & { type: EntityType }): void;
  kill(entity: Entity): void;
  emit(event: GameEvent): void;
  /** View centre, and half the view width when it is known (absent in most tests: no view limit). */
  camera: { x: number; halfView?: number };
  /** Bounds of the active boss arena, when one is set (mid-boss attacks read it). */
  arena?: { left: number; right: number } | null;
}

/** 'select' is the hero choice screen, opened from the title. */
export type Screen = 'menu' | 'select' | 'playing' | 'stage-clear' | 'game-over' | 'victory';
