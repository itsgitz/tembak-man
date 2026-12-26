import type { StageConfig } from './types.js';
import { PICKUP_W, PICKUP_H } from '../entities/pickup.js';

export function validateStage(config: StageConfig): void {
  const { length, cameraMaxX, spawns, bossTrigger, endGate, platforms, bosses, pickups, ground } = config;

  if (!bosses || bosses.length === 0) {
    throw new Error(`stage ${config.id} needs at least one boss in bosses`);
  }

  if (cameraMaxX !== length) {
    throw new Error(`cameraMaxX (${cameraMaxX}) must equal length (${length})`);
  }

  for (const spawn of spawns) {
    if (spawn.x >= bossTrigger.x) {
      throw new Error(`spawn at x=${spawn.x} must be before bossTrigger.x=${bossTrigger.x}`);
    }
  }

  if (bossTrigger.x >= endGate.x) {
    throw new Error(`bossTrigger.x (${bossTrigger.x}) must be less than endGate.x (${endGate.x})`);
  }

  if (endGate.x >= length) {
    throw new Error(`endGate.x (${endGate.x}) must be less than length (${length})`);
  }

  for (const p of platforms) {
    if (p.x + p.width > length) {
      throw new Error(`platform at x=${p.x} with width=${p.width} exceeds stage length=${length}`);
    }
  }

  // a weapon crate lies inside the stage, before the boss, and stands on a ground or platform top
  for (const c of pickups) {
    if (c.x < 0 || c.x + PICKUP_W > length) {
      throw new Error(`pickup at x=${c.x} is outside the stage (length=${length})`);
    }
    if (c.x >= bossTrigger.x) {
      throw new Error(`pickup at x=${c.x} must be before bossTrigger.x=${bossTrigger.x}`);
    }
    const surfaces = [...ground, ...platforms];
    const standsOn = surfaces.some((s) => c.y === s.y + s.height && c.x >= s.x && c.x + PICKUP_W <= s.x + s.width);
    if (!standsOn) {
      throw new Error(`pickup at x=${c.x}, y=${c.y} does not stand on a ground or platform top (height ${PICKUP_H})`);
    }
  }
}
