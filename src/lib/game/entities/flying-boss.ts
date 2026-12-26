// CAPUNG: the flying boss of stage 3. A dragonfly-shaped gunship that stays in the air and
// attacks the hero from above. Type stays 'boss', so bullets, rockets, grenades and defeat work
// through the same paths as the tank bosses. Pure game-core code: no svelte, no three.

import type { Entity, World } from '../types.js';
import { nextEntityId } from './ids.js';
import { bossPhaseFor } from '../systems/boss-ai.js';
import { isOnScreen } from '../systems/view-cull.js';
import { ARENA_WALL_MARGIN, clampX } from '../systems/arena.js';
import { ENEMY_GRENADE_W, ENEMY_GRENADE_H } from './enemy-grenade.js';

export const FLYING_BOSS_W = 5;
export const FLYING_BOSS_H = 2;
export const FLYING_HOVER_Y = 7;
export const FLYING_BOB_AMPLITUDE = 0.25;
export const FLYING_BOB_PERIOD_MS = 2200;

export const FLYING_APPROACH_MIN_MS = 900;
export const FLYING_APPROACH_MAX_MS = 1800;
export const FLYING_APPROACH_SPEED = 4;
export const FLYING_RETURN_SPEED = 9;
export const FLYING_SWAY_AMPLITUDE = 3;
export const FLYING_SWAY_PERIOD_MS = 4000;
export const FLYING_STATION_DEAD_ZONE = 0.5;

/** Rounding room for a body that touches the view edge at an arena wall. */
const VIEW_EPSILON = 0.01;

export const FLYING_WINDUP_MS = 700;
export const FLYING_RECOVER_MS = 900;

export const AIM_SHOT_COUNT = 3;
export const AIM_SHOT_INTERVAL_MS = 150;
export const AIM_BULLET_SPEED = 11;
export const AIM_BULLET_W = 0.4;
export const AIM_BULLET_H = 0.15; // the size every enemy bullet has in the game
export const AIM_ATTACK_MS = (AIM_SHOT_COUNT - 1) * AIM_SHOT_INTERVAL_MS + 200;
/** Chin gun offset from the boss front edge, and height above the hitbox bottom. */
export const CHIN_GUN_DX = 0.35;
export const CHIN_GUN_Y = 0.45;
export const MUZZLE_FLASH_MS = 80;

export const BOMB_FLY_SPEED = 9;
export const BOMB_COUNT = 5;
export const BOMB_SPACING = 6.5;
export const BOMB_LAND_Y = 1;
export const BOMB_GRENADE_W = ENEMY_GRENADE_W;
export const BOMB_GRENADE_H = ENEMY_GRENADE_H;

export const RAIN_WAVES = 2;
export const RAIN_WAVE_DELAY_MS = 1400;
export const RAIN_ATTACK_MS = RAIN_WAVE_DELAY_MS + 300;
export const RAIN_Y = 12.5;
export const RAIN_SPEED = 8;
export const RAIN_HALF_WIDTH = 9;
export const RAIN_COLUMN_STEP = 1.4;
export const RAIN_GAP = 4;
export const RAIN_GAP_OFFSET = 3.5;
export const RAIN_BULLET_W = 0.4;
export const RAIN_BULLET_H = 0.15;

export type FlyingBossAttack = 'aim' | 'bombs' | 'rain';
export type FlyingBossState = 'approach' | 'windup' | 'attack' | 'recover';

/** Attack order per phase. A phase change starts the new list at the next attack. */
export const ATTACKS_BY_PHASE: Readonly<Record<number, readonly FlyingBossAttack[]>> = {
  1: ['aim'],
  2: ['bombs', 'aim'],
  3: ['rain', 'bombs', 'aim'],
};

export interface FlyingBossEntity extends Entity {
  type: 'boss';
  bossKind: 'capung';
  hp: number;
  hpMax: number;
  phase: number;
  midState: FlyingBossState;
  attack?: FlyingBossAttack;
  stateMs: number;
  telegraph: boolean;
  facingRight: boolean;
  muzzleFlash: number;
  flashMs: number;
}

function chinGun(self: FlyingBossEntity): { x: number; y: number } {
  return {
    x: self.facingRight ? self.x + self.w - CHIN_GUN_DX : self.x + CHIN_GUN_DX,
    y: self.y + CHIN_GUN_Y,
  };
}

function shootAim(self: FlyingBossEntity, world: World, targetX: number, targetY: number): void {
  const gun = chinGun(self);
  let dx = targetX - gun.x;
  let dy = targetY - gun.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) { dx = 0; dy = -1; } else { dx /= len; dy /= len; }
  world.spawn({
    type: 'bullet-enemy',
    x: gun.x - AIM_BULLET_W / 2,
    y: gun.y - AIM_BULLET_H / 2,
    vx: dx * AIM_BULLET_SPEED,
    vy: dy * AIM_BULLET_SPEED,
    w: AIM_BULLET_W,
    h: AIM_BULLET_H,
  });
  self.muzzleFlash = MUZZLE_FLASH_MS;
  self.flashMs = MUZZLE_FLASH_MS;
}

function dropBomb(self: FlyingBossEntity, world: World, atX: number): void {
  const cx = atX + self.w / 2;
  world.spawn({
    type: 'grenade-enemy',
    x: cx - BOMB_GRENADE_W / 2,
    y: self.y,
    vx: 0,
    vy: 0,
    landY: BOMB_LAND_Y,
  });
  world.emit({ type: 'enemy-throw', x: cx, y: self.y });
}

function spawnRainWave(world: World, player: Entity, wave: number): void {
  const heroCx = player.x + player.w / 2;
  const arena = world.arena;
  const walkMin = arena ? arena.left + ARENA_WALL_MARGIN + player.w / 2 : -Infinity;
  const walkMax = arena ? arena.right - ARENA_WALL_MARGIN - player.w / 2 : Infinity;

  let side = wave % 2 === 0 ? 1 : -1;
  let gapCx = heroCx + side * RAIN_GAP_OFFSET;
  if (gapCx < walkMin || gapCx > walkMax) {
    side = -side;
    gapCx = heroCx + side * RAIN_GAP_OFFSET;
    if (gapCx < walkMin || gapCx > walkMax) gapCx = Math.max(walkMin, Math.min(walkMax, gapCx));
  }

  const rowLeft = Math.max(arena ? arena.left : -Infinity, heroCx - RAIN_HALF_WIDTH);
  const rowRight = Math.min(arena ? arena.right : Infinity, heroCx + RAIN_HALF_WIDTH);
  const skipHalf = RAIN_GAP / 2 + RAIN_BULLET_W / 2;
  for (let x = rowLeft; x <= rowRight + 1e-9; x += RAIN_COLUMN_STEP) {
    if (Math.abs(x - gapCx) < skipHalf) continue;
    world.spawn({
      type: 'bullet-enemy',
      x: x - RAIN_BULLET_W / 2,
      y: RAIN_Y,
      vx: 0,
      vy: -RAIN_SPEED,
      w: RAIN_BULLET_W,
      h: RAIN_BULLET_H,
    });
  }
}

/** True when the whole body is inside the view, so the player can see every warning. */
function isFullyInView(self: Entity, world: World): boolean {
  const { x, halfView = Infinity } = world.camera;
  return self.x >= x - halfView - VIEW_EPSILON && self.x + self.w <= x + halfView + VIEW_EPSILON;
}

export function createFlyingBoss(x: number, y: number, hp: number): FlyingBossEntity {
  let patternPhase = 1;
  let patternIndex = 0;
  let aimFired = 0;
  let lockedX = x;
  let lockedY = y;
  let bombDir = 1;
  let bombsDropped = 0;
  let bombDistance = 0;
  let rainWaves = 0;
  let bobMs = 0;

  const entity: FlyingBossEntity = {
    id: nextEntityId(),
    type: 'boss',
    bossKind: 'capung',
    x, y,
    vx: 0, vy: 0,
    w: FLYING_BOSS_W,
    h: FLYING_BOSS_H,
    alive: true,
    mesh: null,
    hp,
    hpMax: hp,
    phase: 1,
    midState: 'approach',
    attack: undefined,
    stateMs: 0,
    telegraph: false,
    facingRight: true,
    muzzleFlash: 0,
    flashMs: 0,

    update(dt: number, world: World): void {
      if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);

      // gentle bob: it never descends while alive
      bobMs += dt;
      const bob = Math.sin((bobMs / FLYING_BOB_PERIOD_MS) * Math.PI * 2) * FLYING_BOB_AMPLITUDE;
      this.y = y + bob;
      this.phase = bossPhaseFor(this.hp, this.hpMax);

      const player = world.entities.find((e) => e.type === 'player' && e.alive);
      if (!player) {
        // no live hero: hover, no attack
        this.vx = 0;
        this.telegraph = false;
        this.attack = undefined;
        this.midState = 'approach';
        this.stateMs = 0;
        return;
      }

      const selfCx = this.x + this.w / 2;
      const heroCx = player.x + player.w / 2;
      this.stateMs += dt;

      const enterRecover = (): void => {
        this.vx = 0;
        this.telegraph = false;
        this.midState = 'recover';
        this.stateMs = 0;
      };

      const chooseAttack = (): FlyingBossAttack => {
        if (patternPhase !== this.phase) { patternPhase = this.phase; patternIndex = 0; }
        const list = ATTACKS_BY_PHASE[this.phase] ?? ATTACKS_BY_PHASE[1];
        return list[patternIndex % list.length];
      };

      const startWindup = (): void => {
        this.attack = chooseAttack();
        this.midState = 'windup';
        this.stateMs = 0;
        this.telegraph = true;
        this.vx = 0;
        this.facingRight = heroCx >= selfCx;
      };

      switch (this.midState) {
        case 'approach': {
          this.telegraph = false;
          this.vx = 0;
          this.facingRight = heroCx >= selfCx;

          const fullyInView = isFullyInView(this, world);

          const sway = Math.sin((this.stateMs / FLYING_SWAY_PERIOD_MS) * Math.PI * 2) * FLYING_SWAY_AMPLITUDE;
          const stationX = heroCx - this.w / 2 + sway;
          const dx = stationX - this.x;
          const speed = fullyInView ? FLYING_APPROACH_SPEED : FLYING_RETURN_SPEED;
          const step = speed * (dt / 1000);
          if (Math.abs(dx) <= step) this.x = stationX;
          else this.x += Math.sign(dx) * step;
          this.vx = dx === 0 ? 0 : Math.sign(dx) * speed;

          const arena = world.arena;
          if (arena) this.x = clampX(this.x, this.w, arena.left, arena.right);

          const inPlace = Math.abs(stationX - this.x) <= FLYING_STATION_DEAD_ZONE;
          if (isFullyInView(this, world) && this.stateMs >= FLYING_APPROACH_MIN_MS &&
              (inPlace || this.stateMs >= FLYING_APPROACH_MAX_MS)) {
            startWindup();
          }
          break;
        }

        case 'windup': {
          this.vx = 0;
          this.telegraph = true;
          if (!isOnScreen(this, world)) {
            // the hero ran out of its sight: drop the warning, follow, and warn again with the same attack
            this.telegraph = false;
            this.attack = undefined;
            this.midState = 'approach';
            this.stateMs = 0;
            break;
          }
          if (this.stateMs >= FLYING_WINDUP_MS) {
            patternIndex += 1;
            this.midState = 'attack';
            this.stateMs = 0;
            this.telegraph = false;
            this.facingRight = heroCx >= selfCx;
            if (this.attack === 'aim') {
              // lock the hero's centre at the end of the wind-up
              lockedX = heroCx;
              lockedY = player.y + player.h / 2;
              aimFired = 0;
              shootAim(this, world, lockedX, lockedY);
              aimFired = 1;
            } else if (this.attack === 'bombs') {
              const arena = world.arena;
              const dxHero = heroCx - selfCx;
              if (Math.abs(dxHero) < 0.5) {
                const roomLeft = arena ? selfCx - arena.left : selfCx;
                const roomRight = arena ? arena.right - selfCx : selfCx;
                bombDir = roomRight >= roomLeft ? 1 : -1;
              } else {
                bombDir = dxHero >= 0 ? 1 : -1;
              }
              this.facingRight = bombDir > 0;
              bombsDropped = 0;
              bombDistance = 0;
              dropBomb(this, world, this.x);
              bombsDropped = 1;
              this.vx = bombDir * BOMB_FLY_SPEED;
            } else if (this.attack === 'rain') {
              rainWaves = 0;
              spawnRainWave(world, player, rainWaves);
              rainWaves = 1;
            } else {
              enterRecover();
            }
          }
          break;
        }

        case 'attack': {
          if (this.attack === 'aim') {
            this.vx = 0;
            if (!isOnScreen(this, world)) { enterRecover(); break; }
            while (aimFired < AIM_SHOT_COUNT && this.stateMs >= aimFired * AIM_SHOT_INTERVAL_MS) {
              shootAim(this, world, lockedX, lockedY);
              aimFired += 1;
            }
            if (this.stateMs >= AIM_ATTACK_MS) enterRecover();
          } else if (this.attack === 'bombs') {
            const dir = bombDir;
            const startX = this.x;
            const step = BOMB_FLY_SPEED * (dt / 1000);
            let nextX = startX + dir * step;
            let stop = false;

            const arena = world.arena;
            if (arena) {
              if (dir > 0 && nextX + this.w >= arena.right) { nextX = arena.right - this.w; stop = true; }
              else if (dir < 0 && nextX <= arena.left) { nextX = arena.left; stop = true; }
            }
            const halfView = world.camera.halfView ?? Infinity;
            if (!stop && Number.isFinite(halfView)) {
              const viewLeft = world.camera.x - halfView;
              const viewRight = world.camera.x + halfView - this.w;
              if (dir > 0 && nextX >= viewRight) { nextX = viewRight; stop = true; }
              else if (dir < 0 && nextX <= viewLeft) { nextX = viewLeft; stop = true; }
            }
            if (arena) nextX = clampX(nextX, this.w, arena.left, arena.right);

            const moved = Math.abs(nextX - startX);
            const oldDistance = bombDistance;
            bombDistance += moved;
            this.x = nextX;
            this.vx = stop ? 0 : dir * BOMB_FLY_SPEED;

            while (bombsDropped < BOMB_COUNT && bombDistance >= bombsDropped * BOMB_SPACING) {
              const at = bombsDropped * BOMB_SPACING;
              const frac = moved > 1e-9 ? (at - oldDistance) / moved : 0;
              const dropX = startX + dir * Math.max(0, Math.min(1, frac)) * moved;
              dropBomb(this, world, dropX);
              bombsDropped += 1;
            }
            if (stop || bombsDropped >= BOMB_COUNT) enterRecover();
          } else if (this.attack === 'rain') {
            this.vx = 0;
            if (rainWaves < RAIN_WAVES && this.stateMs >= rainWaves * RAIN_WAVE_DELAY_MS) {
              spawnRainWave(world, player, rainWaves);
              rainWaves += 1;
            }
            if (this.stateMs >= RAIN_ATTACK_MS) enterRecover();
          } else {
            enterRecover();
          }
          break;
        }

        case 'recover': {
          this.vx = 0;
          this.telegraph = false;
          if (this.stateMs >= FLYING_RECOVER_MS) {
            this.midState = 'approach';
            this.stateMs = 0;
            this.attack = undefined;
          }
          break;
        }
      }

      const arena = world.arena;
      if (arena) this.x = clampX(this.x, this.w, arena.left, arena.right);
    },
  };

  return entity;
}
