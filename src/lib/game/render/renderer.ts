import * as THREE from 'three';
import type { Entity } from '../types.js';
import type { StageTheme } from '../stages/types.js';
import type { SceneContext } from './scene.js';
import { CAMERA_CENTRE_Y } from './scene.js';
import type { AnimatedParts, AnimateFn, AnimLocal, AnimState, DieFn } from './factories/types.js';
import { createPlayerMesh } from './factories/player-mesh.js';
import { createSoldierMesh, createTurretMesh, createDroneMesh } from './factories/enemy-meshes.js';
import { createShieldSoldierMesh } from './factories/shield-soldier-mesh.js';
import { createBossMesh } from './factories/boss-mesh.js';
import { createMidBossMesh } from './factories/mid-boss-mesh.js';
import { createCapungMesh } from './factories/capung-mesh.js';
import { isFlyingBoss } from '../bosses.js';
import { createFXPool, createBulletMeshPool, BULLET_LOOK, ROCKET_SMOKE_MS } from './factories/fx-mesh.js';
import type { FXKind } from './factories/fx-mesh.js';
import type { SpriteMesh } from './pixel/sprite.js';
import { createGroundMesh, createPlatformMesh } from './factories/terrain-mesh.js';
import { createShadowPool } from './factories/shadow-mesh.js';
import { ENEMIES, ENEMY_TYPES, type EnemyType } from '../enemies.js';
import { createGrenadeMesh } from './factories/grenade-mesh.js';
import { createThrowerMesh } from './factories/thrower-mesh.js';
import { createEnemyGrenadeMesh } from './factories/enemy-grenade-mesh.js';
import { createEndGateMesh } from './factories/gate-mesh.js';
import { createCrateMesh } from './factories/crate-mesh.js';
import { createPrisonerMesh } from './factories/prisoner-mesh.js';
import { createRewardMesh } from './factories/reward-mesh.js';
import { createVehicleMesh, VEHICLE_HEAD_DX, VEHICLE_DRIVE_RAISE } from './factories/vehicle-mesh.js';

const EXPLODABLE = new Set<string>([...ENEMY_TYPES, 'boss']);
const SHADOWED = new Set<string>(['player', ...ENEMY_TYPES, 'boss', 'prisoner', 'vehicle']);
const BULLETS = new Set(['bullet-player', 'bullet-enemy']);
// these origins sit at the hitbox CENTRE (x + w/2, y + h/2); actors sit at bottom-centre (x + w/2, y)
const CENTRED_Y = new Set(['bullet-player', 'bullet-enemy', 'grenade', 'grenade-enemy']);

/**
 * Highest terrain top under world x (inclusive span) that is at or below the feet.
 * Returns null over a pit. Reads the entity list only: no allocation per call.
 */
function terrainTopBelow(entities: Entity[], x: number, feet: number): number | null {
  let best: number | null = null;
  for (const t of entities) {
    if (t.type !== 'terrain' || !t.alive) continue;
    if (x < t.x || x > t.x + t.w) continue;
    const top = t.y + t.h;
    if (top > feet + 0.01) continue; // terrain above the feet (we are under a platform)
    if (best === null || top > best) best = top;
  }
  return best;
}

const DEATH_ANIM_MS = 180;
const HIT_FLASH_MS = 80;

interface MeshEntry {
  mesh: THREE.Object3D;
  prevX: number;
  prevY: number;
  w: number;
  h: number;
  entityType: string;
  animate?: AnimateFn;
  parts?: AnimatedParts;
  local: AnimLocal;
  prevHp?: number;
  hitFlashMs: number;
  /** The entity itself, to read why it left the world. */
  ent: Entity;
}

interface DyingEntry {
  mesh: THREE.Object3D;
  life: number;
  total: number;
  vy: number;
  kind: FXKind;
  x: number; // FX centre (hitbox centre)
  y: number;
  parts?: AnimatedParts;
  die?: DieFn;
  explodeAtStart: boolean;
  groundBurstMs?: number;
  groundBurstDone: boolean;
  local: AnimLocal;
}

function fxKindFor(entityType: string): FXKind {
  if (entityType === 'boss') return 'boss';
  if (entityType in ENEMIES) return ENEMIES[entityType as EnemyType].death;
  return 'default';
}

// recursively free geometries, materials and (unless shared) material textures of a removed object
function deepDispose(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        const mat = m as THREE.MeshLambertMaterial;
        if (!mat.userData.sharedMap) mat.map?.dispose();
        mat.dispose();
      }
    }
  });
}

export interface Renderer {
  syncEntities(entities: Entity[]): void;
  renderFrame(entities: Entity[], alpha: number, cameraX: number, dt?: number): void;
  triggerFX(x: number, y: number, kind?: FXKind): void;
  triggerMuzzleSmoke(x: number, y: number): void;
  /** Small bright spark burst where a bullet hits a riot shield. */
  triggerSpark(x: number, y: number): void;
  shake(intensity: number, durationMs: number): void;
  setStageTheme(theme: StageTheme): void;
  /** Drop every mesh at once (no death animation). Call when a new stage starts. */
  resetScene(): void;
  dispose(): void;
}

/** Hides a bullet mesh (it stays pooled in the scene) or removes and frees any other mesh. */
function freeLiveMesh(scene: THREE.Scene, bulletPool: { release(m: THREE.Mesh): void }, entry: { mesh: THREE.Object3D; entityType: string }): void {
  if (BULLETS.has(entry.entityType)) {
    bulletPool.release(entry.mesh as THREE.Mesh);
    return;
  }
  scene.remove(entry.mesh);
  deepDispose(entry.mesh);
}

export function createRenderer(ctx: SceneContext): Renderer {
  const { scene, renderer, camera, background } = ctx;
  renderer.localClippingEnabled = true;
  const driveClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const driveClipList = [driveClip];
  const meshMap = new Map<number, MeshEntry>();
  const fxPool = createFXPool(scene, 64);
  const bulletPool = createBulletMeshPool(scene, 40);
  const shadowPool = createShadowPool(scene, 16);
  const dying: DyingEntry[] = [];

  let tMs = 0;
  let shakeIntensity = 0;
  let shakeDuration = 0;
  let shakeTotalMs = 0;
  let stageTheme: StageTheme = 'jungle';
  const CAMERA_BASE_Y = CAMERA_CENTRE_Y;

  function meshForEntity(entity: Entity): THREE.Object3D | null {
    switch (entity.type) {
      case 'player': return createPlayerMesh(entity.hero);
      case 'enemy-soldier': return createSoldierMesh();
      case 'enemy-shield': return createShieldSoldierMesh();
      case 'enemy-turret': return createTurretMesh();
      case 'enemy-drone': return createDroneMesh();
      case 'enemy-thrower': return createThrowerMesh();
      case 'boss': {
        if (entity.midBoss) return createMidBossMesh(entity.midBoss);
        const kind = entity.bossKind ?? 'truk';
        if (isFlyingBoss(kind)) return createCapungMesh();
        return createBossMesh(kind);
      }
      case 'bullet-player': return bulletPool.acquire(entity.weapon ?? 'pistol');
      case 'bullet-enemy': return bulletPool.acquire('enemy');
      case 'grenade': return createGrenadeMesh();
      case 'grenade-enemy': return createEnemyGrenadeMesh();
      case 'end-gate': return createEndGateMesh();
      case 'pickup':
        if (entity.reward && entity.reward.kind !== 'weapon') return createRewardMesh(entity.reward.kind);
        return createCrateMesh(entity.weapon === 'shotgun' || entity.weapon === 'rocket' ? entity.weapon : 'machinegun');
      case 'prisoner': return createPrisonerMesh();
      case 'vehicle': return createVehicleMesh();
      case 'terrain': {
        if (entity.terrainKind === 'ground') {
          return createGroundMesh({ x: entity.x, y: entity.y, width: entity.w, height: entity.h }, stageTheme);
        }
        return createPlatformMesh({ x: entity.x, y: entity.y, width: entity.w, height: entity.h }, stageTheme);
      }
      default: return null;
    }
  }

  function shadowScaleFor(entity: Entity): number {
    if (entity.midBoss) return 2.8;
    if (entity.type === 'boss') return 3.2;
    if (entity.type === 'vehicle') return 2.8;
    if (entity.type === 'enemy-drone') return 1.1;
    return 1;
  }

  return {
    syncEntities(entities: Entity[]): void {
      const liveIds = new Set(entities.filter(e => e.alive).map(e => e.id));

      for (const ent of entities) {
        if (!ent.alive || meshMap.has(ent.id)) continue;
        const mesh = meshForEntity(ent);
        if (!mesh) continue;
        scene.add(mesh);
        const animate = mesh.userData.animate as AnimateFn | undefined;
        const parts = mesh.userData.parts as AnimatedParts | undefined;
        meshMap.set(ent.id, {
          mesh,
          prevX: ent.x,
          prevY: ent.y,
          w: ent.w,
          h: ent.h,
          entityType: ent.type,
          animate,
          parts,
          local: { walkT: 0 },
          prevHp: (ent as Entity & { hp?: number }).hp,
          hitFlashMs: 0,
          ent,
        });
        if (SHADOWED.has(ent.type)) shadowPool.acquire(ent.id, shadowScaleFor(ent));
      }

      for (const [id, entry] of meshMap) {
        if (!liveIds.has(id)) {
          shadowPool.release(id);
          if (EXPLODABLE.has(entry.entityType) && !entry.ent.leftBehind) {
            // brief death animation (userData.die or default spin), then shard burst
            const kind = fxKindFor(entry.entityType);
            const cx = entry.prevX + entry.w / 2;
            const cy = entry.prevY + entry.h / 2;
            const explodeAtStart = entry.mesh.userData.explodeAtStart === true;
            if (explodeAtStart) fxPool.explode(cx, cy, kind);
            const total: number = entry.mesh.userData.dieMs ?? DEATH_ANIM_MS;
            dying.push({
              mesh: entry.mesh,
              life: total,
              total,
              vy: 3,
              kind,
              x: cx,
              y: cy,
              parts: entry.parts,
              die: entry.mesh.userData.die as DieFn | undefined,
              explodeAtStart,
              groundBurstMs: entry.mesh.userData.groundBurstMs as number | undefined,
              groundBurstDone: false,
              local: entry.local,
            });
            meshMap.delete(id);
            continue;
          }
          // terrain (incl. cloned texture), player, grenade, gate meshes are freed; bullets return to the pool
          freeLiveMesh(scene, bulletPool, entry);
          meshMap.delete(id);
        }
      }
    },

    renderFrame(entities: Entity[], alpha: number, cameraX: number, dt = 16): void {
      tMs += dt;
      const player = entities.find(e => e.type === 'player' && e.alive) as (Entity & { vehicle?: { alive?: boolean } | null }) | undefined;

      for (const ent of entities) {
        if (!ent.alive) continue;
        if (ent.type === 'terrain') continue;
        const entry = meshMap.get(ent.id);
        if (!entry) continue;

        const ix = entry.prevX + (ent.x - entry.prevX) * alpha;
        const iy = entry.prevY + (ent.y - entry.prevY) * alpha;
        const drivingPlayer = ent.type === 'player' && !!(ent as Entity & { vehicle?: { alive?: boolean } | null }).vehicle?.alive;
        const occupiedVehicle = ent.type === 'vehicle' && !!(ent as Entity & { occupied?: boolean }).occupied;
        entry.mesh.position.x = ix + ent.w / 2 + (drivingPlayer ? (ent.facingRight === false ? -VEHICLE_HEAD_DX : VEHICLE_HEAD_DX) : 0);
        entry.mesh.position.y = iy + (CENTRED_Y.has(ent.type) ? ent.h / 2 : 0) + (drivingPlayer ? VEHICLE_DRIVE_RAISE : 0);
        entry.prevX = ent.x;
        entry.prevY = ent.y;

        // the hero's own blob shadow is hidden while he sits in the tank
        if (drivingPlayer) shadowPool.hide(ent.id);
        else if (SHADOWED.has(ent.type)) {
          const cx = ix + ent.w / 2;
          const top = terrainTopBelow(entities, cx, iy);
          if (top === null) shadowPool.hide(ent.id);
          else shadowPool.place(ent.id, cx, top, iy - top);
        }

        // while driving, clip the hero mesh at the hatch line so only his head shows above the tank
        if (ent.type === 'player') {
          const clipOn = drivingPlayer ? 1 : 0;
          if (entry.local.clipOn !== clipOn) {
            entry.local.clipOn = clipOn;
            entry.mesh.traverse((o) => {
              if (!(o instanceof THREE.Mesh)) return;
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) {
                const mat = m as THREE.MeshBasicMaterial;
                mat.clippingPlanes = drivingPlayer ? driveClipList : null;
                mat.needsUpdate = true;
              }
            });
          }
          if (drivingPlayer) driveClip.constant = -(iy + VEHICLE_DRIVE_RAISE + 1.9);
        }

        // bullet rotation to travel direction; player bullets shrink near the fight zone edge
        if (BULLETS.has(ent.type)) {
          if (ent.vx !== 0 || ent.vy !== 0) entry.mesh.rotation.z = Math.atan2(ent.vy, ent.vx);
          const s = ent.fade ?? 1;
          entry.mesh.scale.set(s, s, 1);
        }

        // player bullets: a flickering sprite (rocket exhaust) and a smoke trail (rocket)
        if (ent.type === 'bullet-player' && ent.weapon) {
          const look = BULLET_LOOK[ent.weapon];
          if (look.frames > 1) (entry.mesh as SpriteMesh).setFrame(look.anim, Math.floor(tMs / look.frameMs) % look.frames);
          if (ent.weapon === 'rocket') {
            entry.local.smokeMs = (entry.local.smokeMs ?? 0) - dt;
            // no smoke from a rocket that hangs in a frozen world (game over, stage clear, victory)
            const moved = entry.local.smokeX !== ent.x || entry.local.smokeY !== ent.y;
            entry.local.smokeX = ent.x;
            entry.local.smokeY = ent.y;
            if (moved && entry.local.smokeMs <= 0) {
              const len = Math.hypot(ent.vx, ent.vy) || 1;
              fxPool.puff(ix + ent.w / 2 - (ent.vx / len) * 1.3, iy + ent.h / 2 - (ent.vy / len) * 1.3);
              entry.local.smokeMs = ROCKET_SMOKE_MS;
            }
          }
        }

        // white hit-flash after an hp drop
        const hp = (ent as Entity & { hp?: number }).hp;
        if (hp !== undefined) {
          if (entry.prevHp !== undefined && hp < entry.prevHp) entry.hitFlashMs = HIT_FLASH_MS;
          entry.prevHp = hp;
        }

        // facing: entity hint if set, else toward the player (enemies/boss)
        const facingRight = ent.facingRight ?? (player ? player.x + player.w / 2 > ent.x + ent.w / 2 : true);

        // per-entity animation
        if (entry.animate && entry.parts) {
          entry.local.tMs = tMs;
          const invincible = ent.type === 'vehicle' && occupiedVehicle && player && player.vehicle === ent
            ? !!player.invincible
            : ent.invincible;
          const state: AnimState = {
            vx: ent.vx,
            vy: ent.vy,
            grounded: ent.onGround ?? true,
            facingRight,
            muzzleFlash: ent.muzzleFlash ?? 0,
            flashMs: ent.flashMs,
            weapon: ent.weapon,
            phase: ent.phase,
            invincible,
            tMs,
            aimAngle: ent.aimAngle,
            aimUp: ent.aimUp,
            crouching: ent.crouching,
            knifeMs: ent.knifeMs,
            telegraph: ent.telegraph,
            windupMs: ent.windupMs,
            throwMs: ent.throwMs,
            alert: ent.alert,
            shieldUp: ent.shieldUp,
            shieldState: ent.shieldState,
            shieldHitMs: ent.shieldHitMs,
            hp,
            hpMax: (ent as Entity & { hpMax?: number }).hpMax,
            w: ent.w,
            h: ent.h,
            hitFlash: entry.hitFlashMs > 0 ? entry.hitFlashMs : undefined,
            prisonerState: ent.prisonerState,
            stateMs: ent.stateMs,
            attack: ent.attack,
            midState: ent.midState,
            occupied: ent.type === 'vehicle' ? occupiedVehicle : drivingPlayer,
            driving: drivingPlayer,
          };
          entry.animate(entry.mesh, entry.parts, state, dt, entry.local);
        }
        if (entry.hitFlashMs > 0) entry.hitFlashMs = Math.max(0, entry.hitFlashMs - dt);
      }

      // advance death animations
      for (let i = dying.length - 1; i >= 0; i--) {
        const d = dying[i];
        d.life -= dt;
        const elapsed = Math.min(d.total, d.total - d.life);
        if (d.groundBurstMs !== undefined && !d.groundBurstDone && elapsed >= d.groundBurstMs) {
          d.groundBurstDone = true;
          fxPool.explode(d.mesh.position.x, 1 + 0.75, 'boss');
          shakeIntensity = 0.7;
          shakeDuration = 300;
          shakeTotalMs = 300;
        }
        if (d.die && d.parts) {
          // the die function owns position and rotation
          d.die(d.mesh, d.parts, elapsed, d.local);
        } else {
          d.vy -= 14 * (dt / 1000);
          d.mesh.position.y += d.vy * (dt / 1000);
          d.mesh.rotation.z += 0.012 * dt;
        }
        if (d.life <= 0) {
          scene.remove(d.mesh);
          deepDispose(d.mesh);
          if (!d.explodeAtStart) fxPool.explode(d.x, d.y, d.kind);
          dying.splice(i, 1);
        }
      }

      // update FX
      fxPool.update(dt);

      // parallax background (with cloud drift)
      background.update(cameraX, 0, dt);

      // apply camera with optional shake offset
      if (shakeDuration > 0) {
        shakeDuration -= dt;
        // 1 at the start of the shake, 0 at its end (fraction of the total duration)
        const t = Math.max(0, shakeDuration / shakeTotalMs);
        camera.position.x = cameraX + (Math.random() - 0.5) * shakeIntensity * t;
        camera.position.y = CAMERA_BASE_Y + (Math.random() - 0.5) * shakeIntensity * 0.5 * t;
      } else {
        camera.position.x = cameraX;
        camera.position.y = CAMERA_BASE_Y;
      }
      renderer.render(scene, camera);
    },

    triggerFX(x: number, y: number, kind: FXKind = 'default'): void {
      fxPool.explode(x, y, kind);
    },

    triggerMuzzleSmoke(x: number, y: number): void {
      fxPool.puff(x, y);
    },

    triggerSpark(x: number, y: number): void {
      fxPool.spark(x, y);
    },

    shake(intensity: number, durationMs: number): void {
      shakeIntensity = intensity;
      shakeDuration = durationMs;
      shakeTotalMs = durationMs;
    },

    setStageTheme(theme: StageTheme): void {
      stageTheme = theme;
      background.setTheme(theme);
    },

    resetScene(): void {
      for (const [id, entry] of meshMap) {
        shadowPool.release(id);
        freeLiveMesh(scene, bulletPool, entry);
      }
      meshMap.clear();
      for (const d of dying) {
        scene.remove(d.mesh);
        deepDispose(d.mesh);
      }
      dying.length = 0;
      fxPool.clear();
      shakeIntensity = 0;
      shakeDuration = 0;
      shakeTotalMs = 0;
    },

    dispose(): void {
      for (const [id, entry] of meshMap) {
        shadowPool.release(id);
        freeLiveMesh(scene, bulletPool, entry);
      }
      meshMap.clear();
      for (const d of dying) {
        scene.remove(d.mesh);
        deepDispose(d.mesh);
      }
      dying.length = 0;
      // the pools remove their own pooled meshes from the scene
      fxPool.dispose();
      bulletPool.dispose();
      shadowPool.dispose();
    },
  };
}
