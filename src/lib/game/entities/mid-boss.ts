// Mid-boss: a smaller boss that blocks the way in the middle of a stage.
// Type stays 'boss', so bullets, rockets, grenades, contact and the end gate work the same.
// Pure game-core code: no svelte, no three.

import type { Entity, World } from '../types.js';
import { nextEntityId } from './ids.js';
import {
  MID_BOSSES,
  MID_BOSS_W,
  MID_BOSS_H,
  type MidBossKind,
  type MidBossAttack,
} from '../mid-bosses.js';
import { throwVelocity } from './thrower.js';
import { ENEMY_GRENADE_W, ENEMY_GRENADE_H } from './enemy-grenade.js';

/** Least time in approach before a wind-up can start. */
export const APPROACH_MIN_MS = 1000;
/** After this long it attacks from any distance, so a hero who crowds it against a wall is not safe. */
export const APPROACH_MAX_MS = 1800;
/** Wind-up time with a visible telegraph before each attack. */
export const WINDUP_MS = 700;
/** Standing still after each attack before approaching again. */
export const RECOVER_MS = 800;
export const APPROACH_SPEED = 3;
/** Distance from the hero the mid-boss tries to keep while approaching. */
export const APPROACH_GAP = 7;
/** Half-width of the stand-still band around APPROACH_GAP (no jitter). */
export const APPROACH_DEAD_ZONE = 0.5;
export const CHARGE_SPEED = 10;
export const CHARGE_MAX_MS = 1100;
/** Burst bullets fly horizontally at this height above the mid-boss's feet. */
export const BURST_SHOT_Y = 1.5;
export const BURST_INTERVAL_MS = 180;
export const BURST_COUNT = 3;
export const BURST_BULLET_SPEED = 10;
export const BURST_BULLET_W = 0.4;
export const BURST_BULLET_H = 0.4;
export const MORTAR_SECOND_GAP = 3.5;
export const MUZZLE_FLASH_MS = 80;
const MORTAR_ATTACK_MS = 250;
const BURST_ATTACK_MS = (BURST_COUNT - 1) * BURST_INTERVAL_MS + 200;

export interface MidBossEntity extends Entity {
  type: 'boss';
  midBoss: MidBossKind;
  hp: number;
  hpMax: number;
  phase: number;
  midState: 'approach' | 'windup' | 'attack' | 'recover';
  attack?: MidBossAttack;
  stateMs: number;
  telegraph: boolean;
  facingRight: boolean;
  muzzleFlash: number;
  flashMs: number;
}

export function createMidBoss(x: number, y: number, kind: MidBossKind, hp?: number): MidBossEntity {
  const def = MID_BOSSES[kind];
  const maxHp = hp ?? def.hp;
  const attacks = def.attacks;
  let attackIndex = 0;
  let burstFired = 0;

  const entity: MidBossEntity = {
    id: nextEntityId(),
    type: 'boss',
    midBoss: kind,
    x, y,
    vx: 0, vy: 0,
    w: MID_BOSS_W, h: MID_BOSS_H,
    alive: true,
    mesh: null,
    hp: maxHp,
    hpMax: maxHp,
    phase: 1,
    midState: 'approach',
    attack: undefined,
    stateMs: 0,
    telegraph: false,
    facingRight: false,
    muzzleFlash: 0,
    flashMs: 0,

    update(dt: number, world: World): void {
      if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
      this.phase = this.hp > this.hpMax / 2 ? 1 : 2;

      const player = world.entities.find(e => e.type === 'player' && e.alive);
      if (!player) {
        // no live hero: stand still, no attack
        this.vx = 0;
        this.telegraph = false;
        this.attack = undefined;
        this.midState = 'approach';
        this.stateMs = 0;
        return;
      }

      const selfCx = this.x + this.w / 2;
      const playerCx = player.x + player.w / 2;
      const dx = playerCx - selfCx;
      this.stateMs += dt;

      const enterRecover = (): void => {
        this.vx = 0;
        this.telegraph = false;
        this.midState = 'recover';
        this.stateMs = 0;
      };

      const startBurstShot = (): void => {
        const dir = this.facingRight ? 1 : -1;
        const bx = this.facingRight ? this.x + this.w : this.x - BURST_BULLET_W;
        world.spawn({
          type: 'bullet-enemy',
          x: bx,
          y: this.y + BURST_SHOT_Y,
          vx: dir * BURST_BULLET_SPEED,
          vy: 0,
          w: BURST_BULLET_W,
          h: BURST_BULLET_H,
        });
        this.muzzleFlash = MUZZLE_FLASH_MS;
        this.flashMs = MUZZLE_FLASH_MS;
      };

      const fireMortar = (): void => {
        const dir = this.facingRight ? 1 : -1;
        const from = { x: selfCx, y: this.y + this.h + 0.2 };
        const targets = [
          { x: playerCx, y: player.y },
          { x: playerCx + dir * MORTAR_SECOND_GAP, y: player.y },
        ];
        const arena = world.arena;
        for (const target of targets) {
          if (arena) target.x = Math.max(arena.left + 0.2, Math.min(arena.right - 0.2, target.x));
          const v = throwVelocity(from, target);
          world.spawn({
            type: 'grenade-enemy',
            x: from.x - ENEMY_GRENADE_W / 2,
            y: from.y - ENEMY_GRENADE_H / 2,
            vx: v.vx,
            vy: v.vy,
            landY: target.y,
          });
        }
        world.emit({ type: 'enemy-throw', x: from.x, y: from.y });
        this.muzzleFlash = MUZZLE_FLASH_MS;
        this.flashMs = MUZZLE_FLASH_MS;
      };

      switch (this.midState) {
        case 'approach': {
          this.telegraph = false;
          this.facingRight = dx >= 0;
          const dist = Math.abs(dx);
          let moveDir = 0;
          if (dist > APPROACH_GAP + APPROACH_DEAD_ZONE) moveDir = Math.sign(dx);
          else if (dist < APPROACH_GAP - APPROACH_DEAD_ZONE) moveDir = -Math.sign(dx);
          this.vx = moveDir * APPROACH_SPEED;
          this.x += this.vx * (dt / 1000);
          const inPlace = Math.abs(dist - APPROACH_GAP) <= APPROACH_DEAD_ZONE;
          if (this.stateMs >= APPROACH_MAX_MS || (this.stateMs >= APPROACH_MIN_MS && inPlace)) {
            this.attack = attacks[attackIndex % attacks.length];
            attackIndex = (attackIndex + 1) % attacks.length;
            this.midState = 'windup';
            this.stateMs = 0;
            this.telegraph = true;
            this.vx = 0;
          }
          break;
        }
        case 'windup': {
          this.vx = 0;
          this.telegraph = true;
          if (this.stateMs >= WINDUP_MS) {
            this.midState = 'attack';
            this.stateMs = 0;
            this.telegraph = false;
            burstFired = 0;
            if (this.attack === 'charge') {
              this.vx = (this.facingRight ? 1 : -1) * CHARGE_SPEED;
            } else if (this.attack === 'mortar') {
              this.vx = 0;
              fireMortar();
            } else if (this.attack === 'burst') {
              this.vx = 0;
              startBurstShot();
              burstFired = 1;
            }
          }
          break;
        }
        case 'attack': {
          if (this.attack === 'charge') {
            const dir = this.facingRight ? 1 : -1;
            this.vx = dir * CHARGE_SPEED;
            this.x += this.vx * (dt / 1000);
            let hitWall = false;
            const arena = world.arena;
            if (arena) {
              if (dir > 0 && this.x + this.w >= arena.right) {
                this.x = arena.right - this.w;
                hitWall = true;
              } else if (dir < 0 && this.x <= arena.left) {
                this.x = arena.left;
                hitWall = true;
              }
            }
            if (hitWall || this.stateMs >= CHARGE_MAX_MS) enterRecover();
          } else if (this.attack === 'mortar') {
            this.vx = 0;
            if (this.stateMs >= MORTAR_ATTACK_MS) enterRecover();
          } else if (this.attack === 'burst') {
            this.vx = 0;
            while (burstFired < BURST_COUNT && this.stateMs >= burstFired * BURST_INTERVAL_MS) {
              startBurstShot();
              burstFired += 1;
            }
            if (this.stateMs >= BURST_ATTACK_MS) enterRecover();
          } else {
            enterRecover();
          }
          break;
        }
        case 'recover': {
          this.vx = 0;
          this.telegraph = false;
          if (this.stateMs >= RECOVER_MS) {
            this.midState = 'approach';
            this.stateMs = 0;
            this.attack = undefined;
          }
          break;
        }
      }
    },
  };

  return entity;
}
