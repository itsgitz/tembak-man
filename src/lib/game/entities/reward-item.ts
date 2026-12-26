import type { Entity, World } from '../types.js';
import type { Reward } from '../rewards.js';
import { nextEntityId } from './ids.js';
import { createPickup, PICKUP_W, PICKUP_H } from './pickup.js';

/** A dropped item cannot be taken for this long, so the hero sees it land, in ms. */
export const REWARD_ARM_MS = 400;
/** How far the item hops from the prisoner, in world units. */
export const DROP_DISTANCE = 2;
/** Length of the hop, in ms. */
export const HOP_MS = 450;
const HOP_HEIGHT = 1.2;

/**
 * An item a freed prisoner drops. It hops DROP_DISTANCE to the side the hero faces, lands on the
 * same floor as the prisoner, and stays until taken. A weapon drop is a normal crate.
 * x, y: the prisoner's position (bottom left of its hitbox, on the floor).
 */
export function createRewardDrop(x: number, y: number, reward: Reward, towardRight: boolean): Entity {
  const item: Entity = reward.kind === 'weapon'
    ? createPickup(x, y, reward.weapon)
    : {
        id: nextEntityId(),
        type: 'pickup',
        reward,
        x, y,
        vx: 0, vy: 0,
        w: PICKUP_W, h: PICKUP_H,
        alive: true,
        mesh: null,
        update() {},
      };

  const startX = x;
  const floorY = y;
  const endX = x + (towardRight ? DROP_DISTANCE : -DROP_DISTANCE);
  let hopMs = 0;
  item.armMs = REWARD_ARM_MS;
  item.update = (dt: number, _world: World): void => {
    if ((item.armMs ?? 0) > 0) item.armMs = Math.max(0, (item.armMs ?? 0) - dt);
    if (hopMs >= HOP_MS) return;
    hopMs = Math.min(HOP_MS, hopMs + dt);
    const s = hopMs / HOP_MS;
    item.x = startX + (endX - startX) * s;
    item.y = floorY + HOP_HEIGHT * 4 * s * (1 - s);
  };
  return item;
}
