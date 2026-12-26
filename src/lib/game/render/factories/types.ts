import type { WeaponId } from '../../weapons.js';
import type { MidBossAttack } from '../../mid-bosses.js';
import type { FlyingBossAttack } from '../../entities/flying-boss.js';
import type * as THREE from 'three';

export interface AnimatedParts {
  [name: string]: THREE.Object3D;
}

export interface AnimState {
  vx: number;
  vy: number;
  grounded: boolean;
  facingRight: boolean;
  muzzleFlash: number;
  /** Full length of the current flash in ms. */
  flashMs?: number;
  /** Weapon in hand (player only): picks the muzzle flash. Absent means the pistol. */
  weapon?: WeaponId;
  phase?: number;
  invincible?: boolean;
  tMs: number;
  aimAngle?: number;
  /** Player holds aim-up: the gun points straight up. */
  aimUp?: boolean;
  /** Player is crouched on the ground (player only). */
  crouching?: boolean;
  /** Milliseconds left in the knife swing (player only). Above 0 the torso plays the knife anim. */
  knifeMs?: number;
  telegraph?: boolean;
  /** Thrower: ms into the wind-up (render hint). */
  windupMs?: number;
  /** Thrower: ms left in the follow-through after a throw (render hint). */
  throwMs?: number;
  alert?: boolean;
  /** Shield soldier: the riot shield is up. */
  shieldUp?: boolean;
  /** Shield soldier: current state (picks the animation). */
  shieldState?: 'idle' | 'walk' | 'windup' | 'bash' | 'recover';
  /** Shield soldier: ms left in the bright flash after a blocked bullet. */
  shieldHitMs?: number;
  /** Current hit points (actors with hp only). */
  hp?: number;
  /** Maximum hit points (actors with hp only). */
  hpMax?: number;
  /** Hitbox width in world units. The group origin is at hitbox bottom-centre. */
  w: number;
  /** Hitbox height in world units. */
  h: number;
  /** Prisoner rescue state (prisoners only). */
  prisonerState?: 'tied' | 'freed' | 'running';
  /** Milliseconds in the current prisoner state. */
  stateMs?: number;
  /** Milliseconds of white hit-flash left (starts at 80 after an hp drop). Absent when not flashing. */
  hitFlash?: number;
  /** Boss attack currently running (render hint): mid-boss or flying boss. */
  attack?: MidBossAttack | FlyingBossAttack;
  /** Mid-boss state (render hint). */
  midState?: 'approach' | 'windup' | 'attack' | 'recover';
  /** Vehicle: a hero drives it (render hint). */
  occupied?: boolean;
  /** Player: driving a tank, so force the idle pose and hide the gun/flash/knife. */
  driving?: boolean;
}

export interface AnimLocal {
  walkT: number;
  [key: string]: number;
}

/**
 * Optional death hook, set on group.userData.die (needs group.userData.parts too).
 * Called every frame while the mesh is dying instead of the default spin.
 * tMs = ms elapsed since death began.
 */
export type DieFn = (
  root: THREE.Object3D,
  parts: AnimatedParts,
  tMs: number,
  local: AnimLocal,
) => void;

/**
 * Optional group.userData keys read by the renderer:
 * - parts, animate: per-frame animation (see AnimateFn)
 * - die: DieFn; used with parts when present
 * - dieMs: death animation length in ms (default 180)
 * - explodeAtStart: fire the FX burst at death start instead of at the end
 */
export type AnimateFn = (
  root: THREE.Object3D,
  parts: AnimatedParts,
  state: AnimState,
  dt: number,
  local: AnimLocal,
) => void;
