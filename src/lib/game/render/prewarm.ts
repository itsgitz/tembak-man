import { createPlayerMesh } from './factories/player-mesh.js';
import { createSoldierMesh, createTurretMesh, createDroneMesh } from './factories/enemy-meshes.js';
import { createBossMesh } from './factories/boss-mesh.js';
import { createGrenadeMesh } from './factories/grenade-mesh.js';
import { createEndGateMesh } from './factories/gate-mesh.js';
import { createGroundMesh, createPlatformMesh } from './factories/terrain-mesh.js';
import { bakeScenery } from './factories/scenery-layers.js';
import { terrainFrames } from './factories/terrain-frames.js';
import type { StageTheme } from '../stages/types.js';

/** A 1-unit segment: only used to reach the texture cache, so the size does not matter. */
const PROBE = { x: 0, width: 1, y: 0, height: 1 };

/**
 * Work that the first START press and the first enemy spawn would otherwise do: sprite sheet bakes,
 * terrain textures and scenery layers for both stages. Engine-created sets (FX, bullets, shadows,
 * background for the default theme) are baked by createScene/createRenderer and are not repeated here.
 *
 * Every task is idempotent: each one reuses the module cache it fills, so a second run does no work.
 * The UI runs one task per idle slot, so no single task blocks a frame for long.
 */
const JUNGLE: StageTheme = 'jungle';
const INDUSTRIAL: StageTheme = 'industrial';

/**
 * Stage-1 work, in the order it is needed. The first START_TASK_COUNT tasks run inside the START tap:
 * the player sprite and the jungle ground and platform are on the first frame. The rest run in idle slots.
 */
const STAGE_ONE_TASKS: (() => void)[] = [
  () => { createPlayerMesh(); },
  () => { createGroundMesh(PROBE, JUNGLE); },
  () => { createPlatformMesh(PROBE, JUNGLE); },
  // needed within seconds: first enemies (x 50 onwards) and the jungle scenery
  () => { createSoldierMesh(); },
  () => { createTurretMesh(); },
  () => { createDroneMesh(); },
  () => { terrainFrames(JUNGLE); },
  () => { bakeScenery(JUNGLE); },
  // needed later: boss arena and the end gate
  () => { createGrenadeMesh(); },
  () => { createBossMesh(); },
  () => { createEndGateMesh(); },
];

/** Stage-2 work: industrial terrain and scenery. Idle slots only. */
const STAGE_TWO_TASKS: (() => void)[] = [
  () => { createGroundMesh(PROBE, INDUSTRIAL); },
  () => { createPlatformMesh(PROBE, INDUSTRIAL); },
  () => { terrainFrames(INDUSTRIAL); },
  () => { bakeScenery(INDUSTRIAL); },
];

/** Every task, in order. The first `prewarmStartCount` run in the START tap; the rest run in idle slots. */
export const prewarmTasks: (() => void)[] = [...STAGE_ONE_TASKS, ...STAGE_TWO_TASKS];

/** Number of leading tasks that START must finish before the first frame of stage 1. */
export const prewarmStartCount: number = 3;

/** Run every prewarm task now. Safe to call more than once. */
export function prewarmSprites(): void {
  for (const task of prewarmTasks) task();
}
