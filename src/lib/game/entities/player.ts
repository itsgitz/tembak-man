import type { Entity, World } from '../types.js';
import { DEFAULT_HERO, type HeroId } from '../heroes.js';
import { WEAPONS, DEFAULT_WEAPON, resetWeapon, spendAmmo, type WeaponId } from '../weapons.js';
import { nextEntityId } from './ids.js';
import { KNIFE_COOLDOWN_MS, KNIFE_MS, knifeVictims } from '../systems/knife.js';
import { tryBoard, updateDriving } from '../systems/driving.js';
import type { VehicleEntity } from './vehicle.js';

const GRAVITY = 30;
const MOVE_SPEED = 8;
const JUMP_FORCE = 15;
const BULLET_COOLDOWN = WEAPONS[DEFAULT_WEAPON].cooldownMs; // ms, kept for the pistol's existing callers
const GRENADE_COOLDOWN = 800; // ms
const INVINCIBILITY_DURATION = 1500; // ms
/** Aim-up muzzle offset from the player origin (bottom centre), in world units. Matches the raised gun in player-frames.ts. */
export const AIM_UP_MUZZLE_DX = 0.75;
export const AIM_UP_MUZZLE_Y = 2.25;
/** Hitbox height standing, and crouched (the top of the hitbox drops by the difference). */
export const STAND_H = 2;
export const CROUCH_H = 1.2;
/** Horizontal muzzle height while crouched, from the player origin (bottom centre). Matches the crouch gun in player-frames.ts. */
export const CROUCH_MUZZLE_Y = 0.5;
/** Horizontal shot hitbox (the size the game has always used for it). */
const BULLET_W = 0.4;
const BULLET_H = 0.15;
const BULLET_UP_W = 0.2;
const BULLET_UP_H = 0.5;
export const PIT_DEATH_Y = -5;
/** Grenades per life. Refilled at stage start, on respawn, and after a hit that costs a life. */
export const MAX_GRENADES = 10;

export interface PlayerEntity extends Entity {
  type: 'player';
  hp: number;
  onGround: boolean;
  invincible: boolean;
  invincibleTimer: number;
  bulletCooldown: number;
  grenadeCooldown: number;
  facingRight: boolean;
  aimUp: boolean;
  /** Held down on the ground: low hitbox, no run, low muzzle. Set every update. */
  crouching: boolean;
  /** vy at the end of the last update, before landing. Tells a landing from the top of a fling. */
  endVy: number;
  grenades: number;
  /** Weapon in hand. The pistol unless a crate gave another one. */
  weapon: WeaponId;
  /** Rounds left (Infinity for the pistol). */
  ammo: number;
  /** Ms left before the next knife swing can start. */
  knifeCooldown: number;
  /** Ms left in the current swing (0 when no swing). */
  knifeMs: number;
  /** True in the tick a swing starts. processCollisions resolves the strike and clears it. */
  knifeStrike: boolean;
  /** Driven tank, or null on foot. */
  vehicle: VehicleEntity | null;
}

export function createPlayer(x: number, y: number, hero: HeroId = DEFAULT_HERO): PlayerEntity {
  return {
    id: nextEntityId(),
    type: 'player',
    hero,
    x, y,
    vx: 0, vy: 0,
    w: 1, h: STAND_H,
    alive: true,
    mesh: null,
    hp: 1,
    onGround: false,
    invincible: false,
    invincibleTimer: 0,
    bulletCooldown: 0,
    grenadeCooldown: 0,
    facingRight: true,
    aimUp: false,
    crouching: false,
    endVy: -1,
    grenades: MAX_GRENADES,
    weapon: DEFAULT_WEAPON,
    ammo: WEAPONS[DEFAULT_WEAPON].startAmmo,
    knifeCooldown: 0,
    knifeMs: 0,
    knifeStrike: false,
    vehicle: null,

    update(dt: number, world: World): void {
      if (this.vehicle) {
        updateDriving(this, this.vehicle, world, dt);
        return;
      }
      // boarding comes before the guns, so the press never fires the hero's own weapon too
      if (tryBoard(this, world)) return;
      const { actions } = world;

      // crouch: held down and really on the ground. onGround is stale after a walk off a ledge or a
      // knockback, so look at vy: every ground tick ends with gravity in vy, then landing sets it to 0.
      // At the top of a fling vy can also be 0, but then the last tick already ended at 0.
      const landed = this.vy === 0 && this.endVy !== 0;
      this.crouching = !!actions.down && this.onGround && landed;

      // aim: held, so it reads the current frame's state. Down wins over up while crouched.
      this.aimUp = !!actions.up && !this.crouching;

      // jump: also stands the hero up, so it runs before the movement step below
      if (actions.jump && this.onGround) {
        this.vy = JUMP_FORCE;
        this.onGround = false;
        this.crouching = false;
        world.emit({ type: 'jump' });
      }
      this.h = this.crouching ? CROUCH_H : STAND_H;

      // movement: a crouched hero turns, but does not run
      if (this.crouching) {
        if (actions.left) this.facingRight = false;
        else if (actions.right) this.facingRight = true;
        this.vx = 0;
      } else if (actions.left) { this.vx = -MOVE_SPEED; this.facingRight = false; }
      else if (actions.right) { this.vx = MOVE_SPEED; this.facingRight = true; }
      else this.vx = 0;

      // gravity
      this.vy -= GRAVITY * (dt / 1000);

      // integrate
      this.x += this.vx * (dt / 1000);
      this.y += this.vy * (dt / 1000);

      // invincibility timer
      if (this.invincible) {
        this.invincibleTimer -= dt;
        if (this.invincibleTimer <= 0) this.invincible = false;
      }

      // cooldowns
      if (this.bulletCooldown > 0) this.bulletCooldown -= dt;
      if (this.grenadeCooldown > 0) this.grenadeCooldown -= dt;
      if (this.knifeCooldown > 0) this.knifeCooldown -= dt;
      if (this.knifeMs > 0) this.knifeMs -= dt;
      if (this.aimUp) this.knifeMs = 0; // aim up ends the swing, so the raised gun shows and fires

      // shoot: a ground enemy in knife reach gets the knife (no bullet, no ammo); otherwise the gun fires.
      // Aim up always uses the gun. While a swing plays, the gun waits.
      const knifeTarget = actions.shoot && !this.aimUp && knifeVictims(this, world.entities).length > 0;
      if (knifeTarget) {
        if (this.knifeCooldown <= 0) {
          this.knifeMs = KNIFE_MS;
          this.knifeCooldown = KNIFE_COOLDOWN_MS;
          this.knifeStrike = true;
          world.emit({ type: 'knife', x: this.facingRight ? this.x + this.w : this.x, y: this.y + 1 });
        }
      }
      const gunWaits = this.knifeMs > 0;
      // the weapon's data sets the rate, damage, speed, spread and flash
      if (actions.shoot && !knifeTarget && !gunWaits && this.bulletCooldown <= 0) {
        const def = WEAPONS[this.weapon];
        this.bulletCooldown = def.cooldownMs;
        this.muzzleFlash = def.flashMs;
        this.flashMs = def.flashMs;
        if (this.aimUp) {
          // straight up from the raised muzzle; the bullet's centre sits on the muzzle point
          const mx = this.x + this.w / 2 + (this.facingRight ? AIM_UP_MUZZLE_DX : -AIM_UP_MUZZLE_DX);
          const my = this.y + AIM_UP_MUZZLE_Y;
          // bulletSize is along the flight: when aimed up, its height is the length
          const bw = def.bulletSize ? def.bulletSize.h : BULLET_UP_W;
          const bh = def.bulletSize ? def.bulletSize.w : BULLET_UP_H;
          for (const angle of def.angles) {
            const rad = (angle * Math.PI) / 180;
            world.spawn({
              type: 'bullet-player', x: mx - bw / 2, y: my - bh / 2,
              vx: -def.speed * Math.sin(rad) + 0, vy: def.speed * Math.cos(rad), w: bw, h: bh,
              damage: def.damage, weapon: this.weapon, range: def.range, blast: def.blast,
            });
          }
          world.emit({ type: 'shoot', x: mx, y: my, weapon: this.weapon });
        } else {
          const bx = this.x + (this.facingRight ? this.w : -0.5);
          const by = this.y + (this.crouching ? CROUCH_MUZZLE_Y : 0.8);
          const dir = this.facingRight ? 1 : -1;
          const bw = def.bulletSize ? def.bulletSize.w : BULLET_W;
          const bh = def.bulletSize ? def.bulletSize.h : BULLET_H;
          for (const angle of def.angles) {
            const rad = (angle * Math.PI) / 180;
            world.spawn({
              type: 'bullet-player', x: bx, y: by,
              vx: dir * def.speed * Math.cos(rad), vy: def.speed * Math.sin(rad), w: bw, h: bh,
              damage: def.damage, weapon: this.weapon, range: def.range, blast: def.blast,
            });
          }
          world.emit({ type: 'shoot', x: bx, y: by, weapon: this.weapon });
        }
        spendAmmo(this);
      }

      // grenade
      if (actions.grenade && this.grenadeCooldown <= 0 && this.grenades > 0) {
        this.grenades -= 1;
        this.grenadeCooldown = GRENADE_COOLDOWN;
        const gy = this.y + (this.crouching ? 0.6 : 1);
        world.spawn({ type: 'grenade', x: this.x + 0.5, y: gy, vx: this.facingRight ? 8 : -8, vy: 6, w: 0.4, h: 0.4 });
        world.emit({ type: 'grenade-throw', x: this.x + 0.5, y: gy });
      }

      // muzzle flash countdown
      if (this.muzzleFlash && this.muzzleFlash > 0) this.muzzleFlash -= dt;

      this.endVy = this.vy;
    },
  };
}

/** A hit that costs a life: grenades refill and the weapon goes back to the pistol. */
export function onLifeLost(player: { grenades?: number; weapon: WeaponId; ammo: number }): void {
  player.grenades = MAX_GRENADES;
  resetWeapon(player);
}

export function damagePlayer(player: PlayerEntity): void {
  if (!player.invincible) {
    player.invincible = true;
    player.invincibleTimer = INVINCIBILITY_DURATION;
  }
}

export const PLAYER_MOVE_SPEED = MOVE_SPEED;
export const PLAYER_JUMP_FORCE = JUMP_FORCE;
export const PLAYER_BULLET_COOLDOWN = BULLET_COOLDOWN;
