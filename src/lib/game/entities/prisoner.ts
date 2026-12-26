import type { Entity, World } from '../types.js';
import type { Reward } from '../rewards.js';
import { nextEntityId } from './ids.js';
import { PIT_DEATH_Y } from './player.js';

/** Prisoner hitbox in world units. The entity x is the left edge and y is the bottom. */
export const PRISONER_W = 1;
export const PRISONER_H = 2;
/** Points for freeing a prisoner. */
export const PRISONER_POINTS = 300;
/** Time the freed prisoner cheers before it runs, in ms. */
export const FREED_MS = 700;
/** Run speed away from the fight (world units per second, to the left). */
export const RUN_SPEED = 9;
/** A running prisoner leaves the level after this long, in ms. */
export const RUN_MS = 4000;
const GRAVITY = 30;

/** A prisoner stands tied until the hero touches it, then cheers and runs. */
export function createPrisoner(x: number, y: number, reward: Reward): Entity {
  return {
    id: nextEntityId(),
    type: 'prisoner',
    x, y,
    vx: 0, vy: 0,
    w: PRISONER_W, h: PRISONER_H,
    alive: true,
    mesh: null,
    prisonerState: 'tied',
    stateMs: 0,
    reward,
    facingRight: true,
    onGround: true,
    update(dt: number, world: World): void {
      if (this.prisonerState === 'tied') return;
      this.stateMs = (this.stateMs ?? 0) + dt;

      if (this.prisonerState === 'freed') {
        if (this.stateMs >= FREED_MS) {
          this.prisonerState = 'running';
          this.stateMs = 0;
          this.facingRight = false;
          this.vx = -RUN_SPEED;
        }
        return;
      }

      // running: walk left, and fall with gravity when the floor ends
      const s = dt / 1000;
      const feetBefore = this.y;
      this.vy -= GRAVITY * s;
      this.x += this.vx * s;
      this.y += this.vy * s;
      // a surface counts when the feet were above it before this step, so a fast fall cannot skip it
      const floor = floorUnder(world, this, feetBefore);
      if (this.vy <= 0 && this.y <= floor) {
        this.y = floor;
        this.vy = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
      if (this.stateMs >= RUN_MS || this.y < PIT_DEATH_Y) this.alive = false;
    },
  };
}

/** Start freeing a tied prisoner: it cheers, then runs. The caller emits the event and drops the reward. */
export function freePrisoner(p: Entity): void {
  p.prisonerState = 'freed';
  p.stateMs = 0;
  p.vx = 0;
  p.vy = 0;
  p.facingRight = true;
}

/** Top of the highest ground or platform under the prisoner that its feet were at or above. -Infinity when none. */
function floorUnder(world: World, p: Entity, feetBefore: number): number {
  let top = -Infinity;
  for (const t of world.entities) {
    if (!t.alive || t.type !== 'terrain') continue;
    const tTop = t.y + t.h;
    if (tTop > feetBefore + 0.01) continue;
    if (p.x + p.w / 2 < t.x || p.x + p.w / 2 > t.x + t.w) continue;
    if (tTop > top) top = tTop;
  }
  return top;
}
