// Grenade thrower: stands still on a platform or the ground and lobs grenades at the hero.
// Pure game-core code: no svelte, no three.

import type { Entity, World } from '../types.js';
import { nextEntityId } from './ids.js';
import { THROW_FLIGHT_MS, ENEMY_GRENADE_GRAVITY, ENEMY_GRENADE_W, ENEMY_GRENADE_H } from './enemy-grenade.js';

export const THROWER_W = 0.8;
export const THROWER_H = 1.8;
/** The hero must be this close (horizontally, centre to centre) for the thrower to act. */
export const THROW_RANGE = 15;
/** Least time from the thrower becoming alert to its first throw's wind-up. */
export const FIRST_THROW_MS = 900;
/** Time the thrower shows its wind-up pose before each throw. */
export const WINDUP_MS = 600;
/** Time from one wind-up to the next. Throw to throw is this long. */
export const CYCLE_MS = 2600;
/** Render hint only: ms of follow-through pose after a throw. No gameplay effect. */
export const THROW_HINT_MS = 250;
/** Where the grenade leaves the hand: ahead of the body centre (along facing), and above the feet. */
const HAND_DX = 0.6;
const HAND_DY = 1.2;

export interface Vec2 { x: number; y: number }

/**
 * Launch velocity that carries a point from `from` to `to` in THROW_FLIGHT_MS under ENEMY_GRENADE_GRAVITY.
 * Horizontal speed is even; vertical speed starts high enough to climb and fall to the target height.
 */
export function throwVelocity(from: Vec2, to: Vec2): { vx: number; vy: number } {
  const T = THROW_FLIGHT_MS / 1000;
  return {
    vx: (to.x - from.x) / T,
    vy: (to.y - from.y) / T + (ENEMY_GRENADE_GRAVITY * T) / 2,
  };
}

export interface ThrowerEntity extends Entity {
  type: 'enemy-thrower';
  hp: number;
  /** Clock in ms, counted from creation. */
  clock: number;
  /** Clock time at which the next wind-up may start. */
  windupAt: number;
  /** Clock time at which the current wind-up started (valid while winding). */
  windupStart: number;
  winding: boolean;
}

/** Launches one grenade at the hero's feet as they are when the wind-up ends, and starts the follow-through. */
function throwGrenade(t: ThrowerEntity, world: World, player: Entity): void {
  const dir = t.facingRight ? 1 : -1;
  const from: Vec2 = { x: t.x + t.w / 2 + dir * HAND_DX, y: t.y + HAND_DY };
  const to: Vec2 = { x: player.x + player.w / 2, y: player.y };
  const v = throwVelocity(from, to);
  world.spawn({
    type: 'grenade-enemy',
    x: from.x - ENEMY_GRENADE_W / 2,
    y: from.y - ENEMY_GRENADE_H / 2,
    vx: v.vx,
    vy: v.vy,
    landY: to.y,
  });
  world.emit({ type: 'enemy-throw', x: from.x, y: from.y });
  t.winding = false;
  t.telegraph = false;
  t.windupMs = 0;
  t.throwMs = THROW_HINT_MS;
  // the next wind-up is one cycle after this one started, so the cadence does not drift
  t.windupAt = t.windupStart + CYCLE_MS;
}

export function createThrower(x: number, y: number): ThrowerEntity {
  return {
    id: nextEntityId(),
    type: 'enemy-thrower',
    x, y,
    vx: 0, vy: 0,
    w: THROWER_W, h: THROWER_H,
    alive: true,
    mesh: null,
    hp: 1,
    facingRight: false,
    alert: false,
    telegraph: false,
    windupMs: 0,
    throwMs: 0,
    clock: 0,
    windupAt: FIRST_THROW_MS,
    windupStart: 0,
    winding: false,

    update(dt: number, world: World): void {
      const self = this as ThrowerEntity;
      self.clock += dt;
      if (self.throwMs && self.throwMs > 0) self.throwMs = Math.max(0, self.throwMs - dt);

      const player = world.entities.find(e => e.type === 'player' && e.alive);
      const dx = player ? player.x + player.w / 2 - (self.x + self.w / 2) : 0;
      // he never starts a throw from outside the view: the player must be able to see the wind-up
      const { x: viewX, halfView = Infinity } = world.camera;
      const onScreen = Math.abs(self.x + self.w / 2 - viewX) <= halfView;
      const inRange = !!player && onScreen && Math.abs(dx) <= THROW_RANGE;
      self.alert = inRange;

      if (self.winding) {
        if (!player) {
          // the hero is dead: the wind-up is dropped, and the next one waits for the hero
          self.winding = false;
          self.telegraph = false;
          self.windupMs = 0;
          self.windupAt = self.clock + FIRST_THROW_MS;
          return;
        }
        // facing is frozen during the wind-up
        self.windupMs = self.clock - self.windupStart;
        if (self.windupMs < WINDUP_MS) return;
        throwGrenade(self, world, player);
        return;
      }

      // out of range or off screen: the first wind-up waits FIRST_THROW_MS after that ends
      if (!inRange) {
        self.windupAt = self.clock + FIRST_THROW_MS;
        return;
      }
      if (dx !== 0) self.facingRight = dx > 0;
      if (self.clock < self.windupAt) return;

      self.winding = true;
      self.windupStart = self.windupAt;
      self.telegraph = true;
      self.windupMs = self.clock - self.windupStart;
    },
  };
}
