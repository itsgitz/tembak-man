import type { Entity, World } from '../types.js';
import { DEFAULT_HERO, type HeroId } from '../heroes.js';

const GRAVITY = 30;
const MOVE_SPEED = 8;
const JUMP_FORCE = 15;
const BULLET_COOLDOWN = 200; // ms
const GRENADE_COOLDOWN = 800; // ms
const INVINCIBILITY_DURATION = 1500; // ms
/** Aim-up shot speed in world units per second (straight up). */
const BULLET_SPEED_UP = 20;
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

let nextId = 1;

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
}

export function createPlayer(x: number, y: number, hero: HeroId = DEFAULT_HERO): PlayerEntity {
  return {
    id: nextId++,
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

      // shoot
      if (actions.shoot && this.bulletCooldown <= 0) {
        this.bulletCooldown = BULLET_COOLDOWN;
        this.muzzleFlash = 80;
        if (this.aimUp) {
          // straight up from the raised muzzle; the bullet's centre sits on the muzzle point
          const mx = this.x + this.w / 2 + (this.facingRight ? AIM_UP_MUZZLE_DX : -AIM_UP_MUZZLE_DX);
          const my = this.y + AIM_UP_MUZZLE_Y;
          world.spawn({
            type: 'bullet-player', x: mx - BULLET_UP_W / 2, y: my - BULLET_UP_H / 2,
            vx: 0, vy: BULLET_SPEED_UP, w: BULLET_UP_W, h: BULLET_UP_H,
          });
          world.emit({ type: 'shoot', x: mx, y: my });
        } else {
          const bx = this.x + (this.facingRight ? this.w : -0.5);
          world.spawn({ type: 'bullet-player', x: bx, y: this.y + 0.8, vx: this.facingRight ? 20 : -20, vy: 0, w: BULLET_W, h: BULLET_H });
          world.emit({ type: 'shoot', x: bx, y: this.y + 0.8 });
        }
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

export function damagePlayer(player: PlayerEntity): void {
  if (!player.invincible) {
    player.invincible = true;
    player.invincibleTimer = INVINCIBILITY_DURATION;
  }
}

export const PLAYER_MOVE_SPEED = MOVE_SPEED;
export const PLAYER_JUMP_FORCE = JUMP_FORCE;
export const PLAYER_BULLET_COOLDOWN = BULLET_COOLDOWN;
