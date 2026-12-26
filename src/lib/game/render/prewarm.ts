import { createPlayerMesh } from './factories/player-mesh.js';
import { createSoldierMesh, createTurretMesh, createDroneMesh } from './factories/enemy-meshes.js';
import { createShieldSoldierMesh } from './factories/shield-soldier-mesh.js';
import { createBossMesh } from './factories/boss-mesh.js';
import { createCapungMesh } from './factories/capung-mesh.js';
import { createMidBossMesh } from './factories/mid-boss-mesh.js';
import type { MidBossKind } from '../mid-bosses.js';
import type { HeroId } from '../heroes.js';
import { HERO_IDS } from '../heroes.js';
import type { TankBossKind } from '../bosses.js';
import { createGrenadeMesh } from './factories/grenade-mesh.js';
import { createThrowerMesh } from './factories/thrower-mesh.js';
import { createEnemyGrenadeMesh } from './factories/enemy-grenade-mesh.js';
import { createEndGateMesh } from './factories/gate-mesh.js';
import { createCrateMesh } from './factories/crate-mesh.js';
import { createVehicleMesh } from './factories/vehicle-mesh.js';
import { CRATE_WEAPONS } from './factories/crate-frames.js';
import { createPrisonerMesh } from './factories/prisoner-mesh.js';
import { createRewardMesh } from './factories/reward-mesh.js';
import { createGroundMesh, createPlatformMesh } from './factories/terrain-mesh.js';
import { bakeScenery } from './factories/scenery-layers.js';
import { terrainFrames } from './factories/terrain-frames.js';
import type { StageTheme } from '../stages/types.js';

/** A 1-unit segment: only used to reach the texture cache, so the size does not matter. */
const PROBE = { x: 0, width: 1, y: 0, height: 1 };

/**
 * Work that the first START press and the first enemy spawn would otherwise do: sprite sheet bakes,
 * terrain textures and scenery layers for all three stages. Engine-created sets (FX, bullets, shadows,
 * background for the default theme) are baked by createScene/createRenderer and are not repeated here.
 *
 * Every task is idempotent: each one reuses the module cache it fills, so a second run does no work.
 * The UI runs one task per idle slot, so no single task blocks a frame for long.
 */
const JUNGLE: StageTheme = 'jungle';
const INDUSTRIAL: StageTheme = 'industrial';
const SNOW: StageTheme = 'snow';

/** Bake one hero's player sprite. Idempotent: a baked hero costs nothing. */
export function bakeHero(hero: HeroId): void {
  createPlayerMesh(hero);
}

/** Bake one boss kind's sprite sheets. Idempotent. */
export function bakeBoss(kind: TankBossKind): void {
  createBossMesh(kind);
}

/** Bake the flying boss sprite sheets. Idempotent. */
export function bakeCapung(): void {
  createCapungMesh();
}

/** Bake one mid-boss kind's sprite sheet. Idempotent. */
export function bakeMidBoss(kind: MidBossKind): void {
  createMidBossMesh(kind);
}

/** Every task in order, for a menu visit. The given (last used) hero bakes first, the others in later idle slots. */
export function buildPrewarmTasks(hero: HeroId): (() => void)[] {
  const others = HERO_IDS.filter((h) => h !== hero);
  return [
    ...stageOneTasks(hero),
    ...others.map((h) => () => bakeHero(h)),
    ...STAGE_TWO_TASKS,
    ...STAGE_THREE_TASKS,
  ];
}

function stageOneTasks(hero: HeroId): (() => void)[] {
  return [
    () => { bakeHero(hero); },
    () => { createGroundMesh(PROBE, JUNGLE); },
    () => { createPlatformMesh(PROBE, JUNGLE); },
    // needed within seconds: the weapon crates (first at x 38) come before the first enemies, one sheet each
    ...CRATE_WEAPONS.map((w) => () => { createCrateMesh(w); }),
    // needed within seconds: the first prisoner (x 52) and the drops it gives
    () => { createPrisonerMesh(); },
    () => { createRewardMesh('grenades'); },
    () => { createRewardMesh('points'); },
    // needed within seconds: first enemies (x 50 onwards) and the jungle scenery
    () => { createSoldierMesh(); },
    () => { createTurretMesh(); },
    () => { createDroneMesh(); },
    () => { createShieldSoldierMesh(); },
    // needed within seconds: the grenadier on the first platform (x 90), and its grenade
    () => { createThrowerMesh(); },
    () => { createEnemyGrenadeMesh(); },
    () => { terrainFrames(JUNGLE); },
    () => { bakeScenery(JUNGLE); },
    // needed later: mid-boss, boss arena and the end gate (both stage-1 bosses)
    () => { createGrenadeMesh(); },
    () => { bakeMidBoss('celeng'); },
    () => { bakeBoss('komodo'); },
    () => { bakeBoss('kumbang'); },
    () => { createEndGateMesh(); },
  ];
}

/** Stage-2 work: industrial terrain and scenery. Idle slots only. */
const STAGE_TWO_TASKS: (() => void)[] = [
  () => { createGroundMesh(PROBE, INDUSTRIAL); },
  () => { createPlatformMesh(PROBE, INDUSTRIAL); },
  () => { terrainFrames(INDUSTRIAL); },
  () => { bakeScenery(INDUSTRIAL); },
  () => { bakeMidBoss('bajaj'); },
  () => { bakeBoss('truk'); },
  () => { createVehicleMesh(); },
];

const STAGE_THREE_TASKS: (() => void)[] = [
  () => { createGroundMesh(PROBE, SNOW); },
  () => { createPlatformMesh(PROBE, SNOW); },
  () => { terrainFrames(SNOW); },
  () => { bakeScenery(SNOW); },
  () => { bakeCapung(); },
];

/** Number of leading tasks that START must finish before the first frame of stage 1. */
export const prewarmStartCount: number = 3;
