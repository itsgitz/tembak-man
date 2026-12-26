import type { Entity, World } from '../types.js';
import { nextEntityId } from './ids.js';
import { isOnScreen } from '../systems/view-cull.js';

export const TELEGRAPH_MS = 400;
/** Render hint only: ms of muzzle flash after a shot. No gameplay effect. */
export const FLASH_MS = 120;
/** Least time from coming into view to a shot, for a turret or drone: the warning shows in full first. */
export const VIEW_DELAY_MS = 600;
/** Soldier bullet height above the soldier's feet. Above the crouched hero's top (1.2), so a crouch dodges it. */
export const SOLDIER_MUZZLE_Y = 1.5;
/** Advance speed toward the hero, world units/s. */
export const SOLDIER_ADVANCE_SPEED = 3;
/** Horizontal range from the hero within which he advances. */
export const SOLDIER_ADVANCE_RANGE = 26;
/** Gap between hitbox edges where he stands and shoots. */
export const SOLDIER_STOP_GAP = 6.5;
/** Extra stop gap per slot in a spawned group; with the 0.8 hitbox this keeps about 1.6 units between a pair. */
export const SOLDIER_STOP_STEP = 2.4;
/** Least gap between two soldiers: one behind another waits instead of walking into him. */
export const SOLDIER_SPACING = 1.6;
/** He resumes advancing when the hero moves this much further than the stop gap. */
export const SOLDIER_RESUME_GAP = 2;
/** He never walks further than this from his spawn x, either way. */
export const SOLDIER_LEASH = 14;
/** Least distance from the edge of the terrain carrying him. */
export const SOLDIER_GROUND_MARGIN = 0.3;
/** Least time from becoming alert (entering the fight zone) to the first shot. */
export const SOLDIER_FIRST_SHOT_MS = 700;
/** Old patrol speed, units/s. */
const PATROL_SPEED = 2;

interface SoldierEntity extends Entity {
  type: 'enemy-soldier';
  hp: number;
  patrolDir: number;
  patrolRange: number;
  patrolOrigin: number;
  patrolInit: boolean;
  shootTimer: number;
  alertRange: number;
  home: number;
  stopGap: number;
  holding: boolean;
  groundChecked: boolean;
  groundMin: number;
  groundMax: number;
  advanceEnabled: boolean;
  advanceMin: number;
  advanceMax: number;
}

interface TurretEntity extends Entity {
  type: 'enemy-turret';
  hp: number;
  shootTimer: number;
}

interface DroneEntity extends Entity {
  type: 'enemy-drone';
  hp: number;
  hoverOffset: number;
  hoverTime: number;
  shootTimer: number;
}

export function createSoldier(
  x: number, y: number, patrolRange = 5, advanceSlot = 0,
  advance?: { min: number; max: number } | null,
): SoldierEntity {
  const self: SoldierEntity = {
    id: nextEntityId(),
    type: 'enemy-soldier',
    x, y,
    vx: -2, vy: 0,
    w: 0.8, h: 1.8,
    alive: true,
    mesh: null,
    hp: 1,
    patrolDir: -1,
    patrolRange,
    patrolOrigin: x,
    patrolInit: false,
    shootTimer: SOLDIER_FIRST_SHOT_MS,
    alert: false,
    alertRange: 12,
    facingRight: false,
    home: x,
    stopGap: SOLDIER_STOP_GAP + advanceSlot * SOLDIER_STOP_STEP,
    holding: false,
    groundChecked: false,
    groundMin: -Infinity,
    groundMax: Infinity,
    advanceEnabled: advance !== null,
    advanceMin: advance?.min ?? -Infinity,
    advanceMax: advance?.max ?? Infinity,

    update(dt: number, world: World): void {
      if (this.muzzleFlash && this.muzzleFlash > 0) this.muzzleFlash -= dt;
      if (!this.groundChecked) findSoldierGround(self, world);

      const player = world.entities.find(e => e.type === 'player' && e.alive);
      const secs = dt / 1000;
      let movedX = 0;

      if (player && this.advanceEnabled) {
        const heroCx = player.x + player.w / 2;
        const selfCx = this.x + this.w / 2;
        const dx = heroCx - selfCx;
        if (Math.abs(dx) <= SOLDIER_ADVANCE_RANGE) {
          this.patrolInit = false;
          const heroRight = dx > 0;
          this.facingRight = heroRight;
          const gap = heroRight ? player.x - (this.x + this.w) : this.x - (player.x + player.w);
          if (gap <= this.stopGap) {
            this.holding = true;
          } else if (this.holding && gap <= this.stopGap + SOLDIER_RESUME_GAP) {
            // hold inside the stop band
          } else {
            this.holding = false;
            const dir = heroRight ? 1 : -1;
            const step = Math.min(SOLDIER_ADVANCE_SPEED * secs, gap - this.stopGap);
            const oldX = this.x;
            const free = freeStep(self, world, dir, step);
            const wanted = Math.max(this.advanceMin, Math.min(this.advanceMax, oldX + dir * free));
            this.x = clampSoldierX(self, wanted);
            movedX = this.x - oldX;
          }
        } else {
          movedX = patrolSoldier(self, secs);
        }
      } else {
        movedX = patrolSoldier(self, secs);
      }
      this.vx = secs > 0 ? movedX / secs : 0;

      // alert detection and shooting
      const dist = player ? Math.abs(player.x - this.x) : Infinity;
      this.alert = dist <= this.alertRange && isOnScreen(this, world);
      if (this.alert) {
        this.shootTimer -= dt;
        if (this.shootTimer <= 0) {
          this.shootTimer = 2000;
          if (player) {
            this.muzzleFlash = FLASH_MS;
            const dir = player.x > this.x ? 1 : -1;
            world.spawn({ type: 'bullet-enemy', x: this.x + 0.4, y: this.y + SOLDIER_MUZZLE_Y, vx: dir * 12, vy: 0, w: 0.4, h: 0.15 });
          }
        }
      } else if (this.shootTimer < SOLDIER_FIRST_SHOT_MS) {
        this.shootTimer = SOLDIER_FIRST_SHOT_MS;
      }
    },
  };
  return self;
}

/** The part of a step he can take without coming nearer than SOLDIER_SPACING to a soldier in front of him. */
function freeStep(self: SoldierEntity, world: World, dir: number, step: number): number {
  let free = step;
  for (const o of world.entities) {
    if (o === self || o.type !== 'enemy-soldier' || !o.alive || Math.abs(o.y - self.y) > 1) continue;
    if ((o.x - self.x) * dir <= 0) continue; // behind him
    const gap = dir > 0 ? o.x - (self.x + self.w) : self.x - (o.x + o.w);
    free = Math.min(free, Math.max(0, gap - SOLDIER_SPACING));
  }
  return free;
}

/** Finds the terrain carrying the soldier at spawn/first update and clamps his x to it with a 0.3 margin. */
function findSoldierGround(self: SoldierEntity, world: World): void {
  self.groundChecked = true;
  let best: Entity | null = null;
  for (const t of world.entities) {
    if (t.type !== 'terrain' || !t.alive) continue;
    const top = t.y + t.h;
    if (Math.abs(top - self.y) > 0.5) continue;
    if (self.x + self.w <= t.x || self.x >= t.x + t.w) continue;
    if (!best || top > best.y + best.h) best = t;
  }
  if (!best) return;
  const lo = best.x + SOLDIER_GROUND_MARGIN;
  const hi = best.x + best.w - SOLDIER_GROUND_MARGIN - self.w;
  if (hi < lo) {
    const mid = (best.x + best.w - self.w) / 2;
    self.groundMin = mid;
    self.groundMax = mid;
  } else {
    self.groundMin = lo;
    self.groundMax = hi;
  }
  self.x = clampSoldierX(self, self.x);
}

/** Keeps x inside the terrain under his feet and the leash range from spawn. */
function clampSoldierX(self: SoldierEntity, x: number): number {
  const lo = Math.max(self.home - SOLDIER_LEASH, self.groundMin);
  const hi = Math.min(self.home + SOLDIER_LEASH, self.groundMax);
  if (hi <= lo) return lo;
  return Math.max(lo, Math.min(hi, x));
}

/** Patrols around where he stands, never outside patrolRange, the terrain or the leash. */
function patrolSoldier(self: SoldierEntity, secs: number): number {
  if (!self.patrolInit) {
    self.patrolInit = true;
    self.patrolOrigin = self.x;
  }
  const lo = Math.max(self.home - SOLDIER_LEASH, self.groundMin, self.advanceMin, self.patrolOrigin - self.patrolRange);
  const hi = Math.min(self.home + SOLDIER_LEASH, self.groundMax, self.advanceMax, self.patrolOrigin + self.patrolRange);
  if (hi <= lo + 1e-9) return 0;
  const oldX = self.x;
  const clamped = Math.max(lo, Math.min(hi, oldX));
  let x = clamped + self.patrolDir * PATROL_SPEED * secs;
  if (x <= lo) { x = lo; self.patrolDir = 1; }
  else if (x >= hi) { x = hi; self.patrolDir = -1; }
  self.x = x;
  if (x < oldX - 1e-9) self.facingRight = false;
  else if (x > oldX + 1e-9) self.facingRight = true;
  return x - oldX;
}

export function createTurret(x: number, y: number): TurretEntity {
  return {
    id: nextEntityId(),
    type: 'enemy-turret',
    x, y,
    vx: 0, vy: 0,
    w: 1.2, h: 1.2,
    alive: true,
    mesh: null,
    hp: 3,
    shootTimer: 1500,
    aimAngle: 0,
    telegraph: false,

    update(dt: number, world: World): void {
      const player = world.entities.find(e => e.type === 'player' && e.alive);
      if (player) {
        const dx = player.x - this.x;
        const dy = player.y - (this.y + 0.8);
        this.aimAngle = Math.atan2(dy, dx);
      }

      this.shootTimer -= dt;
      if (!isOnScreen(this, world)) this.shootTimer = Math.max(this.shootTimer, VIEW_DELAY_MS);
      this.telegraph = this.shootTimer > 0 && this.shootTimer <= TELEGRAPH_MS;
      if (this.muzzleFlash && this.muzzleFlash > 0) this.muzzleFlash -= dt;

      if (this.shootTimer <= 0) {
        this.shootTimer = 1500;
        this.telegraph = false;
        if (player) {
          this.muzzleFlash = FLASH_MS;
          const dx = player.x - this.x;
          const dy = player.y - this.y;
          const len = Math.hypot(dx, dy) || 1;
          world.spawn({ type: 'bullet-enemy', x: this.x + 0.6, y: this.y + 0.6, vx: (dx / len) * 10, vy: (dy / len) * 10, w: 0.4, h: 0.15 });
        }
      }
    },
  };
}

export function createDrone(x: number, y: number, altitude = 6): DroneEntity {
  return {
    id: nextEntityId(),
    type: 'enemy-drone',
    x, y: altitude,
    vx: -3, vy: 0,
    w: 1.2, h: 0.8,
    alive: true,
    mesh: null,
    hp: 2,
    hoverOffset: 0,
    hoverTime: 0,
    shootTimer: 1800,
    telegraph: false,

    update(dt: number, world: World): void {
      this.hoverTime += dt;
      this.hoverOffset = Math.sin(this.hoverTime / 600) * 0.5;
      this.x += this.vx * (dt / 1000);

      this.shootTimer -= dt;
      if (!isOnScreen(this, world)) this.shootTimer = Math.max(this.shootTimer, VIEW_DELAY_MS);
      this.telegraph = this.shootTimer > 0 && this.shootTimer <= TELEGRAPH_MS;
      if (this.muzzleFlash && this.muzzleFlash > 0) this.muzzleFlash -= dt;

      if (this.shootTimer <= 0) {
        this.shootTimer = 1800;
        this.telegraph = false;
        this.muzzleFlash = FLASH_MS;
        world.spawn({ type: 'bullet-enemy', x: this.x + 0.6, y: this.y - 0.4, vx: 0, vy: -8, w: 0.3, h: 0.3 });
      }
    },
  };
}
