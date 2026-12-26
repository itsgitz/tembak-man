import type { Entity, World } from '../types.js';
import { DEFAULT_HERO, type HeroId } from '../heroes.js';
import { WEAPONS, DEFAULT_WEAPON, resetWeapon, spendAmmo, type WeaponId } from '../weapons.js';
import { nextEntityId } from './ids.js';
import { KNIFE_COOLDOWN_MS, KNIFE_MS, knifeVictims } from '../systems/knife.js';

const GRAVITY = 30;
const MOVE_SPEED = 8;
const JUMP_FORCE = 15;
const BULLET_COOLDOWN = WEAPONS[DEFAULT_WEAPON].cooldownMs; // ms, kept for the pistol's existing callers
const GRENADE_COOLDOWN = 800; // ms
const INVINCIBILITY_DURATION = 1500; // ms
/** Aim-up muzzle offset from the player origin (bottom centre), in world units. Matches the raised gun in player-frames.ts. */
export const AIM_UP_MUZZLE_DX = 0.75;
export const AIM_UP_MUZZLE_Y = 2.25;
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
}

export function createPlayer(x: number, y: number, hero: HeroId = DEFAULT_HERO): PlayerEntity {
  return {
    id: nextEntityId(),
    type: 'player',
    hero,
    x, y,
    vx: 0, vy: 0,
    w: 1, h: 2,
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
    grenades: MAX_GRENADES,
    weapon: DEFAULT_WEAPON,
    ammo: WEAPONS[DEFAULT_WEAPON].startAmmo,
    knifeCooldown: 0,
    knifeMs: 0,
    knifeStrike: false,

    update(dt: number, world: World): void {
      const { actions } = world;

      // aim: held, so it reads the current frame's state
      this.aimUp = !!actions.up;

      // movement
      if (actions.left) { this.vx = -MOVE_SPEED; this.facingRight = false; }
      else if (actions.right) { this.vx = MOVE_SPEED; this.facingRight = true; }
      else this.vx = 0;

      // jump
      if (actions.jump && this.onGround) {
        this.vy = JUMP_FORCE;
        this.onGround = false;
        world.emit({ type: 'jump' });
      }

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
      const gunWaits = this.knifeMs > 0 && !this.aimUp;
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
          const dir = this.facingRight ? 1 : -1;
          const bw = def.bulletSize ? def.bulletSize.w : BULLET_W;
          const bh = def.bulletSize ? def.bulletSize.h : BULLET_H;
          for (const angle of def.angles) {
            const rad = (angle * Math.PI) / 180;
            world.spawn({
              type: 'bullet-player', x: bx, y: this.y + 0.8,
              vx: dir * def.speed * Math.cos(rad), vy: def.speed * Math.sin(rad), w: bw, h: bh,
              damage: def.damage, weapon: this.weapon, range: def.range, blast: def.blast,
            });
          }
          world.emit({ type: 'shoot', x: bx, y: this.y + 0.8, weapon: this.weapon });
        }
        spendAmmo(this);
      }

      // grenade
      if (actions.grenade && this.grenadeCooldown <= 0 && this.grenades > 0) {
        this.grenades -= 1;
        this.grenadeCooldown = GRENADE_COOLDOWN;
        world.spawn({ type: 'grenade', x: this.x + 0.5, y: this.y + 1, vx: this.facingRight ? 8 : -8, vy: 6, w: 0.4, h: 0.4 });
        world.emit({ type: 'grenade-throw', x: this.x + 0.5, y: this.y + 1 });
      }

      // muzzle flash countdown
      if (this.muzzleFlash && this.muzzleFlash > 0) this.muzzleFlash -= dt;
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
