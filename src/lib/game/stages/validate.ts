import type { StageConfig } from './types.js';
import { PICKUP_W, PICKUP_H } from '../entities/pickup.js';
import { PRISONER_W } from '../entities/prisoner.js';
import { SHIELD_LEASH } from '../entities/shield-soldier.js';
import { MID_ARENA_HALF } from '../systems/arena.js';
import { VEHICLE_W } from '../entities/vehicle.js';

/** Width of a ground enemy's feet. A spawn with a y must stand on a surface for its full width. */
const SPAWN_FOOT_W = 0.8;

/** Least gap, edge to edge, between a prisoner and a crate or another prisoner: one tile. */
const PRISONER_MIN_GAP = 2;

export function validateStage(config: StageConfig): void {
  const { length, cameraMaxX, spawns, bossTrigger, endGate, platforms, bosses, pickups, ground, prisoners } = config;
  const vehicles = config.vehicles ?? [];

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
    if (spawn.type === 'enemy-shield') {
      // the whole walk range (leash each side, plus the soldier's width) lies on one ground segment at the spawn height
      const top = spawn.y ?? 1;
      const from = spawn.x - SHIELD_LEASH;
      const to = spawn.x + SHIELD_LEASH + 1;
      const room = ground.some((g) => g.y + g.height === top && from >= g.x && to <= g.x + g.width);
      if (!room) {
        throw new Error(`shield soldier at x=${spawn.x} needs ground for its walk range [${from}, ${to}] on one ground segment`);
      }
    }
    // a spawn with a y stands on a ground or platform top at that height, for its full foot width
    if (spawn.y !== undefined) {
      const surfaces = [...ground, ...platforms];
      const standsOn = surfaces.some((s) => spawn.y === s.y + s.height && spawn.x >= s.x && spawn.x + SPAWN_FOOT_W <= s.x + s.width);
      if (!standsOn) {
        throw new Error(`spawn ${spawn.type} at x=${spawn.x}, y=${spawn.y} does not stand on a ground or platform top`);
      }
    }
  }

  if (bossTrigger.x >= endGate.x) {
    throw new Error(`bossTrigger.x (${bossTrigger.x}) must be less than endGate.x (${endGate.x})`);
  }

  // mid-boss arena: inside one ground segment at spawn height, before the final boss, clear of regular spawns
  const mid = config.midBoss;
  const arenaLeft = mid.spawnX - MID_ARENA_HALF;
  const arenaRight = mid.spawnX + MID_ARENA_HALF;
  if (!(mid.triggerX < mid.spawnX)) {
    throw new Error(`midBoss triggerX (${mid.triggerX}) must be less than spawnX (${mid.spawnX})`);
  }
  if (arenaRight >= bossTrigger.x) {
    throw new Error(`mid-boss arena [${arenaLeft}, ${arenaRight}] must end before bossTrigger.x (${bossTrigger.x})`);
  }
  const arenaOnGround = ground.some(
    (g) => g.y + g.height === mid.spawnY && g.x <= arenaLeft && g.x + g.width >= arenaRight,
  );
  if (!arenaOnGround) {
    throw new Error(`mid-boss arena [${arenaLeft}, ${arenaRight}] must lie on one ground segment with top ${mid.spawnY}`);
  }
  for (const spawn of spawns) {
    const groupEnd = spawn.x + 2 * (spawn.count - 1);
    if (groupEnd >= arenaLeft && spawn.x < arenaRight) {
      throw new Error(`spawn at x=${spawn.x} (group ends ${groupEnd}) lies inside the mid-boss arena [${arenaLeft}, ${arenaRight}]`);
    }
    if (spawn.type === 'enemy-shield') {
      const from = spawn.x - SHIELD_LEASH;
      const to = spawn.x + SHIELD_LEASH + 1;
      if (to > arenaLeft && from < arenaRight) {
        throw new Error(`shield soldier at x=${spawn.x} has a walk range [${from}, ${to}] inside the mid-boss arena [${arenaLeft}, ${arenaRight}]`);
      }
    }
  }

  // a vehicle lies on one ground segment top for its full width, before the boss, outside the mid-boss arena,
  // and at least 2 units (edge to edge) from ground-level crates and prisoners
  for (const v of vehicles) {
    const standsOn = ground.some((g) => v.y === g.y + g.height && v.x >= g.x && v.x + VEHICLE_W <= g.x + g.width);
    if (!standsOn) {
      throw new Error(`vehicle at x=${v.x}, y=${v.y} does not lie on one ground segment top for its full width`);
    }
    if (v.x + VEHICLE_W > bossTrigger.x) {
      throw new Error(`vehicle at x=${v.x} must be before bossTrigger.x=${bossTrigger.x}`);
    }
    if (v.x < arenaRight && v.x + VEHICLE_W > arenaLeft) {
      throw new Error(`vehicle at x=${v.x} lies inside the mid-boss arena [${arenaLeft}, ${arenaRight}]`);
    }
    const groundItems: { x: number; w: number }[] = [
      ...pickups.filter((c) => c.y === v.y).map((c) => ({ x: c.x, w: PICKUP_W })),
      ...prisoners.filter((p) => p.y === v.y).map((p) => ({ x: p.x, w: PRISONER_W })),
    ];
    for (const o of groundItems) {
      const gap = Math.max(o.x - (v.x + VEHICLE_W), v.x - (o.x + o.w));
      if (gap < 2) {
        throw new Error(`vehicle at x=${v.x} is closer than 2 units to a ground-level crate or prisoner at x=${o.x}`);
      }
    }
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

  // a tied prisoner lies inside the stage, before the boss, on a ground or platform top, clear of the crates and the other prisoners
  const surfaces = [...ground, ...platforms];
  prisoners.forEach((p, i) => {
    if (p.x < 0 || p.x + PRISONER_W > length) {
      throw new Error(`prisoner at x=${p.x} is outside the stage (length=${length})`);
    }
    if (p.x >= bossTrigger.x) {
      throw new Error(`prisoner at x=${p.x} must be before bossTrigger.x=${bossTrigger.x}`);
    }
    const standsOn = surfaces.some((s) => p.y === s.y + s.height && p.x >= s.x && p.x + PRISONER_W <= s.x + s.width);
    if (!standsOn) {
      throw new Error(`prisoner at x=${p.x}, y=${p.y} does not stand on a ground or platform top`);
    }
    const others: { x: number; w: number }[] = [
      ...pickups.map((c) => ({ x: c.x, w: PICKUP_W })),
      ...prisoners.filter((_, j) => j !== i).map((o) => ({ x: o.x, w: PRISONER_W })),
    ];
    for (const o of others) {
      const gap = Math.max(o.x - (p.x + PRISONER_W), p.x - (o.x + o.w));
      if (gap < PRISONER_MIN_GAP) {
        throw new Error(`prisoner at x=${p.x} is closer than ${PRISONER_MIN_GAP} units to another crate or prisoner at x=${o.x}`);
      }
    }
  });
}
