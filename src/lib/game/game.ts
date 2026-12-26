import type { Entity, World, ActionMap } from './types.js';
import type { StageConfig } from './stages/types.js';
import { createEventBus } from './events.js';
import type { GameEvent, GameEventListener } from './events.js';
import { createLoop } from './loop.js';
import { createActionMap, KeyboardAdapter, consumeEdges } from './systems/input.js';
import { processCollisions, BOSS_POINTS } from './systems/collision.js';
import { Scoring, START_LIVES, STAGE_CLEAR_BONUS_PER_LIFE } from './systems/scoring.js';
import { createSpawnManager } from './systems/spawning.js';
import { createHitStop } from './systems/hitstop.js';
import { createPlayer, MAX_GRENADES } from './entities/player.js';
import { createSoldier, createTurret, createDrone } from './entities/enemies.js';
import { createShieldSoldier } from './entities/shield-soldier.js';
import { createBoss } from './entities/boss.js';
import { createMidBoss } from './entities/mid-boss.js';
import { MID_BOSSES, MID_BOSS_POINTS, MID_BOSS_W } from './mid-bosses.js';
import { createBullet } from './entities/bullet.js';
import { createGrenade } from './entities/grenade.js';
import { createEnemyGrenade } from './entities/enemy-grenade.js';
import { createThrower } from './entities/thrower.js';
import { createGround, createPlatform } from './entities/terrain.js';
import { PIT_DEATH_Y } from './entities/player.js';
import { cullBulletsOutOfView } from './systems/view-cull.js';
import { createArena, bossSpawnInArena, clampCameraCentre, clampX, MID_ARENA_HALF, ARENA_HALF, ARENA_WALL_MARGIN, type Arena } from './systems/arena.js';
import { pitRespawnX, RESPAWN_INVINCIBILITY_MS } from './systems/respawn.js';
import { gameState, setScreen, setPaused, addScore, setLives, setBossHp, setBossName, setGrenades, setWeapon, setVehicle, advanceStage, resetForStage, setPrisonersFreed, setPrisonersTotal } from './state.svelte.js';
import { createPickup } from './entities/pickup.js';
import { createPrisoner } from './entities/prisoner.js';
import { createRewardDrop } from './entities/reward-item.js';
import { createVehicle, type VehicleEntity } from './entities/vehicle.js';
import { HERO_W, syncVehicle } from './systems/driving.js';
import { nextEntityId } from './entities/ids.js';
import { DEFAULT_WEAPON, WEAPONS } from './weapons.js';
import { pickBossKind, BOSS_NAMES, isFlyingBoss, type BossKind } from './bosses.js';
import { createFlyingBoss, FLYING_BOSS_W } from './entities/flying-boss.js';
import { isEnemy } from './enemies.js';
import { DEFAULT_HERO, type HeroId } from './heroes.js';
import { STAGES } from './stages/index.js';
// stage clear shows for the boss death (1.4 s) plus about 1.8 s of text before the next stage starts
export const STAGE_CLEAR_MS = 3200;
/** Longest frame the stage-clear countdown counts, so a background tab cannot skip it. */
const MAX_FRAME_MS = 250;

export interface GameOptions {
  /** Hero to play. Gameplay is the same for every hero. */
  hero?: HeroId;
  /** Returns [0, 1). Picks the stage boss. Injected for tests; defaults to Math.random. */
  random?: () => number;
}

export interface GameInstance {
  start(): void;
  stop(): void;
  /** Pause a playing or stage-clear run. Nothing moves and no timer advances until resume(). */
  pause(): void;
  /** Continue a paused run. Held keys and edge inputs are cleared first. */
  resume(): void;
  getActions(): ActionMap;
  getEntities(): Entity[];
  getCameraX(): number;
  setHalfView(n: number): void;
  /** Release held keys and buttons. Call on rotation, resize or visibility change. */
  releaseAll(): void;
  onResize(): void;
  subscribe(listener: GameEventListener): () => void;
}

export function createGame(
  canvas: HTMLElement,
  onRender: (entities: Entity[], alpha: number, cameraX: number, frameMs: number) => void,
  options: GameOptions = {},
): GameInstance {
  const hero: HeroId = options.hero ?? DEFAULT_HERO;
  const random = options.random ?? Math.random;
  /** Boss for the current stage, picked when the stage starts. */
  let stageBoss: BossKind = STAGES[0].bosses[0];
  let entities: Entity[] = [];
  let cameraX = 0;
  let halfView = 10;
  const actions = createActionMap();
  const kb = new KeyboardAdapter(actions);
  const bus = createEventBus();
  const hitStop = createHitStop();

  // hit-stop: freeze on enemy/boss death
  bus.subscribe((event) => {
    if (event.type === 'enemy-death') hitStop.freeze(3);
    if (event.type === 'prisoner-freed') { prisonersFreed += 1; setPrisonersFreed(prisonersFreed); }
  });

  let scoring = new Scoring(START_LIVES);
  /** Prisoners freed in the current stage. */
  let prisonersFreed = 0;
  let stageIndex = 0;
  let bossLocked = false;
  /** Boss arena: set when the boss fight starts, null otherwise. */
  let arena: Arena | null = null;
  let stageClearStarted = false;
  let midBossSpawned = false;
  let midBossResolved = false;
  let bossSpawned = false;
  let finalBossResolved = false;
  let lastBossPhase = 0;
  let spawnMgr = createSpawnManager([], { onSpawn: () => {} });
  let rafId = 0;
  let lastTime = 0;
  /** Elapsed ms of the current animation frame, clamped so a background tab cannot jump animations. */
  let frameMs = 0;
  /** True between start() and stop(). */
  let active = false;
  let paused = false;
  /** Milliseconds left before the next stage starts, counted down only while stage-clear is on screen. */
  let stageClearCountdown = 0;

  const loop = createLoop({
    onUpdate(dt: number, world: World): void {
      // hit-stop: skip entity updates on frozen frames (render still runs)
      if (hitStop.tick()) return;

      // update all entities
      for (const ent of entities) {
        if (ent.alive) ent.update(dt, world);
      }

      // bullets that left the view are removed, so the mesh pool never runs dry
      cullBulletsOutOfView(entities, cameraX, halfView, !!arena);

      // keep the boss inside the arena; stop its velocity at the edge
      const stage = STAGES[stageIndex];
      const bossNow = entities.find(e => e.type === 'boss' && e.alive);
      if (bossNow && arena) {
        const bx = clampX(bossNow.x, bossNow.w, arena.left, arena.right);
        if (bx !== bossNow.x) { bossNow.x = bx; bossNow.vx = 0; }
      }

      // process collisions
      processCollisions(world, {
        score: scoring.score,
        lives: scoring.lives,
        onScoreChange: addPoints,
        onLivesChange(lives) { scoring.lives = lives; setLives(lives); },
        onGameOver() { loop.transition('game-over'); setScreen('game-over'); },
        onStageClear() { handleStageClear(); },
      });
      // ONE path for a boss defeat: any kill (bullet, rocket, grenade) resolves here once after the collision pass
      if (midBossSpawned && !midBossResolved && !entities.some(e => e.type === 'boss' && e.alive)) {
        midBossResolved = true;
        arena = null;
        // its last shots go with it: the fight is over, so nothing hits the hero afterwards
        clearEnemyShots();
        setBossHp(0, 0);
        setBossName('');
        addPoints(MID_BOSS_POINTS);
        bus.emit({ type: 'mid-boss-defeat' });
      }
      if (bossSpawned && !finalBossResolved && !entities.some(e => e.type === 'boss' && e.alive)) {
        finalBossResolved = true;
        clearEnemyShots();
        addPoints(BOSS_POINTS);
        handleStageClear();
      }

      // save after the whole pass and the boss points: points can still arrive after the hit that ended the run
      if (loop.getScreen() !== 'playing') scoring.saveHiScore();

      // the hero lost the last life in this tick: no spawn, no boss entrance over the game-over screen
      const running = loop.getScreen() === 'playing';

      // mid-boss trigger: arena built around its spawn, body enters from off screen, regular enemies outside the arena leave quietly
      if (running && !midBossSpawned && cameraX >= stage.midBoss.triggerX) {
        midBossSpawned = true;
        const trigPlayer = entities.find(e => e.type === 'player' && e.alive);
        arena = createArena(stage.midBoss.spawnX, trigPlayer ? trigPlayer.x : stage.midBoss.spawnX, MID_ARENA_HALF);
        removeEnemiesOutsideArena(arena);
        const spawnX = bossSpawnInArena(stage.midBoss.spawnX, cameraX, halfView, arena, MID_BOSS_W);
        entities.push(createMidBoss(spawnX, stage.midBoss.spawnY, stage.midBoss.kind, stage.midBoss.hp));
        setBossName(MID_BOSSES[stage.midBoss.kind].name);
        bus.emit({ type: 'mid-boss-start' });
      }

      // spawning pauses while the mid-boss is alive; the final boss waits for it too
      const midFightActive = midBossSpawned && !midBossResolved;
      if (!midFightActive) spawnMgr.update(cameraX);

      // boss trigger: the arena is built around the boss, and the boss enters from off screen
      if (running && !bossSpawned && !midFightActive && cameraX >= stage.bossTrigger.x) {
        bossSpawned = true;
        bossLocked = true;
        const trigPlayer = entities.find(e => e.type === 'player' && e.alive);
        arena = createArena(stage.bossTrigger.bossSpawnX, trigPlayer ? trigPlayer.x : stage.bossTrigger.bossSpawnX);
        removeEnemiesOutsideArena(arena);
        const flyingBoss = isFlyingBoss(stageBoss);
        const spawnX = bossSpawnInArena(stage.bossTrigger.bossSpawnX, cameraX, halfView, arena, flyingBoss ? FLYING_BOSS_W : undefined);
        // stage clear is resolved once in the post-collision path above, not by the boss AI callback
        if (isFlyingBoss(stageBoss)) {
          entities.push(createFlyingBoss(spawnX, stage.bossTrigger.bossSpawnY, stage.bossHp));
        } else {
          entities.push(createBoss(spawnX, stage.bossTrigger.bossSpawnY, stage.bossHp, () => {}, stageBoss));
        }
        setBossName(BOSS_NAMES[stageBoss]);
        // spawn end-gate entity (collision handler already handles it)
        entities.push({
          id: nextEntityId(),
          type: 'end-gate',
          x: stage.endGate.x, y: 0, vx: 0, vy: 0, w: 2, h: 4,
          alive: true, mesh: null,
          update() {},
        });
      }

      // boss HP sync + phase-change events (mid-boss phases are only a damage look)
      const boss = entities.find(e => e.type === 'boss' && e.alive) as
        (Entity & { hp: number; hpMax: number; phase?: number }) | undefined;
      if (boss) {
        setBossHp(boss.hp, boss.hpMax);
        const phase = boss.phase ?? 1;
        if (!boss.midBoss && phase !== lastBossPhase) {
          lastBossPhase = phase;
          bus.emit({ type: 'boss-phase', phase });
        }
      }

      // pit death check
      const player = entities.find(e => e.type === 'player' && e.alive) as any;
      if (player && player.y < PIT_DEATH_Y && loop.getScreen() === 'playing') {
        // a tank that falls into a pit is destroyed with its driver (no ghost tank left behind)
        const driven = (player.vehicle ?? null) as VehicleEntity | null;
        if (driven) {
          driven.alive = false;
          driven.occupied = false;
          player.vehicle = null;
          setVehicle(null);
          bus.emit({ type: 'explosion', x: player.x + player.w / 2, y: player.y + player.h / 2, kind: 'boss' });
          bus.emit({ type: 'vehicle-destroyed' });
        }
        world.kill(player);
        const next = scoring.lives - 1;
        scoring.lives = next;
        setLives(next);
        bus.emit({ type: 'player-hit' });
        if (next <= 0) {
          loop.transition('game-over');
          setScreen('game-over');
          scoring.saveHiScore();
          bus.emit({ type: 'game-over' });
        } else {
          // respawn on the ground just before the pit (inside the arena during a boss fight)
          const deathCx = player.x + player.w / 2;
          const respawnX = arena ? arena.left + ARENA_WALL_MARGIN : pitRespawnX(stage.ground, deathCx, HERO_W);
          const respawned = createPlayer(respawnX, 1, hero);
          respawned.invincible = true;
          respawned.invincibleTimer = RESPAWN_INVINCIBILITY_MS;
          respawned.facingRight = true;
          entities.push(respawned);
        }
      }

      // camera follow and player bounds (re-find in case of respawn)
      const livePlayer = entities.find(e => e.type === 'player' && e.alive) as any;
      if (livePlayer) {
        // the player stays inside the arena during the boss fight, and inside the stage otherwise
        // (a margin off the arena walls, so the screen edge never cuts the hero)
        const lo = arena ? arena.left + ARENA_WALL_MARGIN : stage.cameraMinX;
        const hi = arena ? arena.right - ARENA_WALL_MARGIN : stage.cameraMaxX;
        const px = clampX(livePlayer.x, livePlayer.w, lo, hi);
        if (px !== livePlayer.x) { livePlayer.x = px; livePlayer.vx = 0; }

        // the tank copies the hero after collisions, the pit check and the clamp
        if (livePlayer.vehicle) syncVehicle(livePlayer, livePlayer.vehicle);
        setVehicle(livePlayer.vehicle
          ? { hp: livePlayer.vehicle.hp, hpMax: livePlayer.vehicle.hpMax, shells: livePlayer.vehicle.shells }
          : null);

        const dir = livePlayer.facingRight ? 1 : -1;
        // the camera may reach the real walls, so the margin shows as space between the hero and the screen edge
        const target = clampCameraCentre(
          livePlayer.x + dir * 3, halfView, arena ? arena.left : stage.cameraMinX, arena ? arena.right : stage.cameraMaxX,
        );
        cameraX += (target - cameraX) * 0.1;
        setGrenades(livePlayer.grenades);
        setWeapon(livePlayer.weapon, livePlayer.ammo);
      }

      // dead-sweep
      entities = entities.filter(e => e.alive);

      // consume edge inputs
      consumeEdges(actions);
    },

    onRender(alpha: number): void {
      onRender(entities, alpha, cameraX, frameMs);
    },
  });

  const world: World = {
    get entities() { return entities; },
    actions,
    spawn(template) {
      const ent = buildEntity(template);
      if (ent) entities.push(ent);
    },
    kill(e) { e.alive = false; },
    emit(event: GameEvent) { bus.emit(event); },
    camera: { get x() { return cameraX; }, get halfView() { return halfView; } },
    get arena() { return arena; },
  };

  /** Removes regular enemies outside the arena quietly: no points, no death event. */
  function removeEnemiesOutsideArena(bossArena: Arena): void {
    for (const ent of entities) {
      if (!ent.alive || !isEnemy(ent.type)) continue;
      if (ent.x + ent.w <= bossArena.left || ent.x >= bossArena.right) { ent.leftBehind = true; ent.alive = false; }
    }
  }

  /** Removes live enemy bullets and grenades when a boss fight ends. */
  function clearEnemyShots(): void {
    for (const e of entities) if (e.type === 'bullet-enemy' || e.type === 'grenade-enemy') e.alive = false;
  }

  /** Adds points to the run (the saved high score) and to the HUD. */
  function addPoints(pts: number): void {
    scoring.score += pts;
    addScore(pts);
  }

  function buildEntity(template: Partial<Entity> & { type: Entity['type'] }): Entity | null {
    const id = nextEntityId();
    const base = { id, alive: true, mesh: null, vx: 0, vy: 0, w: 1, h: 1, update: () => {} };
    switch (template.type) {
      case 'bullet-player': return createBullet('bullet-player', template.x ?? 0, template.y ?? 0, template.vx ?? 0, template.vy ?? 0, template.w, template.h, { damage: template.damage, weapon: template.weapon, range: template.range, blast: template.blast });
      case 'bullet-enemy': return createBullet('bullet-enemy', template.x ?? 0, template.y ?? 0, template.vx ?? 0, template.vy ?? 0);
      case 'grenade': return createGrenade(template.x ?? 0, template.y ?? 0, template.vx ?? 0, template.vy ?? 0);
      case 'grenade-enemy': return createEnemyGrenade(template.x ?? 0, template.y ?? 0, template.vx ?? 0, template.vy ?? 0, template.landY ?? template.y ?? 0);
      case 'pickup': return template.reward ? createRewardDrop(template.x ?? 0, template.y ?? 0, template.reward, template.facingRight ?? true) : null;
      default: return null;
    }
  }

  /**
   * Advance bounds for a soldier so it is not drawn into a mid-boss or boss arena.
   * A soldier spawned inside an upcoming arena keeps the old patrol (null = no advance);
   * one outside stops at that arena's border.
   */
  function soldierAdvanceRange(x: number, stage: StageConfig): { min: number; max: number } | null {
    let min = -Infinity;
    let max = Infinity;
    const arenas: Array<[number, number]> = [
      [stage.midBoss.spawnX - MID_ARENA_HALF, stage.midBoss.spawnX + MID_ARENA_HALF],
      [stage.bossTrigger.bossSpawnX - ARENA_HALF, stage.bossTrigger.bossSpawnX + ARENA_HALF],
    ];
    for (const [left, right] of arenas) {
      if (x < left && x + 0.8 <= left) max = Math.min(max, left - 0.8);
      else if (x >= right) min = Math.max(min, right);
      else return null;
    }
    return { min, max };
  }

  function initStage(idx: number): void {
    stageIndex = idx;
    stageClearStarted = false;
    const stage = STAGES[idx];
    entities = [];
    bossLocked = false;
    arena = null;
    midBossSpawned = false;
    midBossResolved = false;
    bossSpawned = false;
    finalBossResolved = false;
    lastBossPhase = 0;
    cameraX = clampCameraCentre(stage.cameraMinX + halfView, halfView, stage.cameraMinX, stage.cameraMaxX);

    // spawn terrain entities
    for (const seg of stage.ground) entities.push(createGround(seg));
    for (const p of stage.platforms) entities.push(createPlatform(p));
    for (const c of stage.pickups) entities.push(createPickup(c.x, c.y, c.weapon));
    for (const p of stage.prisoners) entities.push(createPrisoner(p.x, p.y, p.reward));
    for (const v of stage.vehicles ?? []) entities.push(createVehicle(v.x, v.y));

    entities.push(createPlayer(5, 1, hero));
    stageBoss = pickBossKind(stage.bosses, random);
    setGrenades(MAX_GRENADES);
    setWeapon(DEFAULT_WEAPON, WEAPONS[DEFAULT_WEAPON].startAmmo);

    spawnMgr = createSpawnManager(stage.spawns, {
      halfView: () => halfView,
      margin: 2,
      onSpawn(entry) {
        for (let i = 0; i < entry.count; i++) {
          const offsetX = i * 2;
          switch (entry.type) {
            case 'enemy-soldier': {
              const sx = entry.x + offsetX;
              entities.push(createSoldier(sx, entry.y ?? 1, 5, i, soldierAdvanceRange(sx, stage))); break;
            }
            case 'enemy-turret': entities.push(createTurret(entry.x + offsetX, entry.y ?? 1)); break;
            case 'enemy-drone': entities.push(createDrone(entry.x + offsetX, 0, entry.altitude ?? 6)); break;
            case 'enemy-shield': entities.push(createShieldSoldier(entry.x + offsetX, entry.y ?? 1)); break;
            case 'enemy-thrower': entities.push(createThrower(entry.x + offsetX, entry.y ?? 1)); break;
          }
        }
      },
    });

    resetForStage(idx);
    prisonersFreed = 0;
    setPrisonersTotal(stage.prisoners.length);
    setScreen('playing');
    loop.setScreen('playing');
  }

  function handleStageClear(): void {
    if (stageClearStarted) return; // the boss kill is handled once, whichever path made it
    if (loop.getScreen() !== 'playing') return; // the hero died in the same tick: game over stands
    stageClearStarted = true;
    scoring.onStageClear();
    addScore(STAGE_CLEAR_BONUS_PER_LIFE * scoring.lives);

    if (stageIndex < STAGES.length - 1) {
      loop.transition('stage-clear');
      setScreen('stage-clear');
      stageClearCountdown = STAGE_CLEAR_MS;
    } else {
      loop.transition('victory');
      setScreen('victory');
      scoring.saveHiScore();
    }
  }

  function gameLoop(timestamp: number): void {
    // paused: keep the frame request alive, but nothing ticks or draws, so animations and FX freeze too
    if (paused) {
      rafId = requestAnimationFrame(gameLoop);
      return;
    }
    const elapsed = lastTime ? timestamp - lastTime : 0;
    lastTime = timestamp;
    frameMs = Math.max(0, Math.min(50, elapsed));
    loop.tick(elapsed, world);
    if (loop.getScreen() === 'stage-clear' && stageClearCountdown > 0) {
      stageClearCountdown -= Math.min(elapsed, MAX_FRAME_MS);
      if (stageClearCountdown <= 0) {
        stageClearCountdown = 0;
        initStage(stageIndex + 1);
      }
    }
    // presentation only: the simulation stays paused off the playing screen, but death animations keep drawing
    if (loop.getScreen() !== 'playing') onRender(entities, 1, cameraX, frameMs);
    rafId = requestAnimationFrame(gameLoop);
  }

  // window, not document: 'blur' fires on window only, and keys must release when focus leaves
  const detachKb = kb.attach(canvas.ownerDocument!.defaultView ?? canvas.ownerDocument!);

  return {
    start(): void {
      active = true;
      paused = false;
      setPaused(false);
      stageClearCountdown = 0;
      scoring = new Scoring(START_LIVES);
      setLives(START_LIVES);
      addScore(-gameState.score); // reset score
      scoring.score = 0;
      gameState.score = 0;
      gameState.hiScore = scoring.loadHiScore();
      initStage(0);
      lastTime = 0;
      rafId = requestAnimationFrame(gameLoop);
    },

    stop(): void {
      active = false;
      paused = false;
      setPaused(false);
      stageClearCountdown = 0;
      setVehicle(null);
      cancelAnimationFrame(rafId);
      detachKb();
      loop.transition('menu');
    },

    pause(): void {
      if (!active || paused) return;
      const screen = loop.getScreen();
      if (screen !== 'playing' && screen !== 'stage-clear') return;
      // held input must not survive the pause; edges pressed during it are dropped too
      kb.releaseHeld();
      actions.jump = false;
      actions.grenade = false;
      paused = true;
      setPaused(true);
    },

    resume(): void {
      if (!paused) return;
      kb.releaseHeld();
      actions.jump = false;
      actions.grenade = false;
      loop.onResume();
      lastTime = 0;
      paused = false;
      setPaused(false);
    },

    getActions: () => actions,
    getEntities: () => entities,
    getCameraX: () => cameraX,
    setHalfView(n: number): void { halfView = n; },
    releaseAll(): void { kb.releaseHeld(); },
    onResize(): void { /* handled by scene resize */ },
    subscribe: (listener) => bus.subscribe(listener),
  };
}
