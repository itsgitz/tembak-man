import type { Entity, World } from '../types.js';
import { nextEntityId } from './ids.js';
import type { ShieldState } from '../types.js';

// Shield soldier: a riot shield in front of him stops bullets from the front. Pure game core.

/** Horizontal distance (centre to centre) at which he wakes and starts to walk. */
export const SHIELD_ALERT = 14;
/** Walk speed, units per second. */
export const SHIELD_WALK_SPEED = 1.8;
/** He never walks further than this from his spawn point. */
export const SHIELD_LEASH = 10;
/** He winds up when the gap between the hitbox edges is this small or less (and the heights overlap). */
export const SHIELD_STRIKE_GAP = 2.4;
export const SHIELD_WINDUP_MS = 600;
export const SHIELD_BASH_MS = 240;
export const SHIELD_BASH_SPEED = 10;
export const SHIELD_RECOVER_MS = 900;
/** Time the hero must stay behind him before he turns round. */
export const SHIELD_TURN_MS = 700;
/** Length of the bright flash after a bullet hits the shield. */
export const SHIELD_HIT_MS = 120;

export interface ShieldSoldierEntity extends Entity {
  type: 'enemy-shield';
  hp: number;
  home: number;
  shieldUp: boolean;
  facingRight: boolean;
  shieldState: ShieldState;
  shieldHitMs: number;
  telegraph: boolean;
  alert: boolean;
  /** Milliseconds in the current state. */
  stateMs: number;
  /** Milliseconds the hero has been behind him without a break. */
  behindMs: number;
  /** False until the first tick, which points him at the hero without the turn delay. */
  awake: boolean;
}

/** Hero that a shield soldier reacts to: the first live player. */
function heroOf(world: World): Entity | undefined {
  return world.entities.find((e) => e.type === 'player' && e.alive);
}

export function createShieldSoldier(x: number, y: number): ShieldSoldierEntity {
  return {
    id: nextEntityId(),
    type: 'enemy-shield',
    x, y,
    vx: 0, vy: 0,
    w: 1.0, h: 1.8,
    alive: true,
    mesh: null,
    hp: 1,
    home: x,
    shieldUp: true,
    facingRight: false, // the hero comes from the left; the first tick turns him to the hero
    shieldState: 'idle',
    shieldHitMs: 0,
    telegraph: false,
    alert: false,
    stateMs: 0,
    behindMs: 0,
    awake: false,

    update(dt: number, world: World): void {
      if (this.shieldHitMs > 0) this.shieldHitMs = Math.max(0, this.shieldHitMs - dt);
      this.vx = 0;
      const hero = heroOf(world);
      const secs = dt / 1000;
      if (!this.awake && hero) {
        this.awake = true;
        this.facingRight = centreX(hero) > centreX(this);
      }

      switch (this.shieldState) {
        case 'idle':
        case 'walk':
          idleOrWalk(this, dt, hero, secs);
          break;

        case 'windup':
          // stands still, facing frozen, telegraphed for the whole wind-up
          this.telegraph = true;
          this.stateMs += dt;
          if (this.stateMs >= SHIELD_WINDUP_MS) {
            this.shieldState = 'bash';
            this.stateMs = 0;
            this.telegraph = false;
          }
          break;

        case 'bash': {
          this.shieldUp = true;
          this.stateMs += dt;
          const dir = this.facingRight ? 1 : -1;
          const step = dir * SHIELD_BASH_SPEED * secs;
          this.x = clampLeash(this.x + step, this.home);
          this.vx = dir * SHIELD_BASH_SPEED;
          if (this.stateMs >= SHIELD_BASH_MS) {
            this.shieldState = 'recover';
            this.stateMs = 0;
            this.vx = 0;
          }
          break;
        }

        case 'recover':
          // shield down: no protection from the front
          this.shieldUp = false;
          this.stateMs += dt;
          if (this.stateMs >= SHIELD_RECOVER_MS) {
            this.shieldUp = true;
            this.shieldState = 'walk';
            this.stateMs = 0;
          }
          break;
      }

      this.alert = hero ? horizontalDistance(this, hero) <= SHIELD_ALERT : false;
    },
  } as ShieldSoldierEntity;
}

function centreX(e: Entity): number {
  return e.x + e.w / 2;
}

function horizontalDistance(a: Entity, b: Entity): number {
  return Math.abs(centreX(a) - centreX(b));
}

/** Idle and walk: wake, turn after a long wait behind, strike when close, else walk to the hero within the leash. */
function idleOrWalk(self: ShieldSoldierEntity, dt: number, hero: Entity | undefined, secs: number): void {
  self.shieldUp = true;
  self.telegraph = false;
  if (!hero) { self.shieldState = 'idle'; return; }

  const heroRight = centreX(hero) > centreX(self);
  const heroInFront = heroRight === self.facingRight;

  if (!heroInFront) {
    // hero behind him: stand still and count until he turns round
    self.shieldState = 'idle';
    self.behindMs += dt;
    if (self.behindMs >= SHIELD_TURN_MS) {
      self.facingRight = heroRight;
      self.behindMs = 0;
      self.shieldState = 'walk';
    }
    return;
  }
  self.behindMs = 0;

  if (self.shieldState === 'idle') {
    if (horizontalDistance(self, hero) > SHIELD_ALERT) return;
    self.shieldState = 'walk';
  }

  // strike when close enough and at the same height
  const gap = heroRight ? hero.x - (self.x + self.w) : self.x - (hero.x + hero.w);
  const sameHeight = hero.y < self.y + self.h && hero.y + hero.h > self.y;
  if (gap <= SHIELD_STRIKE_GAP && sameHeight) {
    self.shieldState = 'windup';
    self.stateMs = 0;
    self.telegraph = true;
    return;
  }

  // walk toward the hero, never past the leash
  const dir = heroRight ? 1 : -1;
  const next = clampLeash(self.x + dir * SHIELD_WALK_SPEED * secs, self.home);
  if (next === self.x) { self.shieldState = 'idle'; return; } // at the leash edge: stand, do not walk on the spot
  self.x = next;
  self.vx = dir * SHIELD_WALK_SPEED;
}

/** Keeps x within the leash range of home. */
export function clampLeash(x: number, home: number): number {
  return Math.min(home + SHIELD_LEASH, Math.max(home - SHIELD_LEASH, x));
}
