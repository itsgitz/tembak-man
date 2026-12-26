import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { bakeSheet, createSprite } from '../pixel/sprite.js';
import type { SpriteMesh, SpriteSheet } from '../pixel/sprite.js';
import {
  buildExplosionBig,
  buildExplosionSmall,
  buildExplosionCyan,
  buildDebris,
  buildSpark,
  buildSparkCyan,
  buildPuff,
  buildPlayerTracer,
  buildMachineGunTracer,
  buildShotgunPellet,
  buildRocket,
  buildEnemyOrb,
} from './fx-frames.js';
import type { Pix } from '../pixel/pix.js';
import type { WeaponId } from '../../weapons.js';

// Pooled pixel FX (presentation only). Every effect is a pre-built sprite; nothing is
// allocated during play. Explosion frames run every 45 ms.

export type FXKind = 'soldier' | 'turret' | 'drone' | 'boss' | 'grenade' | 'rocket' | 'default';
/** A player weapon's bullet, or the enemy orb. */
export type BulletKind = WeaponId | 'enemy';

/**
 * Bullet look per player weapon. One table: a new weapon must add its own look and pool here (TypeScript
 * enforces it). `anim` is the sprite anim; `frames` > 1 flickers it every `frameMs`.
 */
export const BULLET_LOOK: Record<WeaponId, {
  build: () => Record<string, Pix[]>;
  key: string;
  /** Pool size: live shots at the widest view, with a margin. */
  count: number;
  anchorX: number;
  anim: string;
  frames: number;
  frameMs: number;
}> = {
  pistol: { build: buildPlayerTracer, key: 'fx-bullet-player', count: 40, anchorX: 0.8, anim: 'streak', frames: 1, frameMs: 0 },
  machinegun: { build: buildMachineGunTracer, key: 'fx-bullet-mg', count: 40, anchorX: 0.8, anim: 'streak', frames: 1, frameMs: 0 },
  // 5 pellets a shell, about 2 shells live at once, 2x margin
  shotgun: { build: buildShotgunPellet, key: 'fx-bullet-shotgun', count: 5 * 2 * 2, anchorX: 0.8, anim: 'pellet', frames: 1, frameMs: 0 },
  // about 2 rockets live at once, with margin
  rocket: { build: buildRocket, key: 'fx-bullet-rocket', count: 12, anchorX: 0.5, anim: 'fly', frames: 2, frameMs: 70 },
};

/** Shots fired in a row at most this often, for the rocket smoke trail. */
export const ROCKET_SMOKE_MS = 90;

const GROUND_Y = 1; // stage ground top
const SHARD_Z = 20;
const BOOM_Z = 21;
const BOOM_FRAME_MS = 45;

interface Particle {
  mesh: SpriteMesh;
  active: boolean;
  age: number; // ms since start; negative while delayed
  life: number;
  frameMs: number;
  frames: number;
  anim: string;
  loop: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  bounce: boolean;
  bounced: boolean;
  fadeMs: number;
  z: number;
}

interface SpawnOpts {
  x: number;
  y: number;
  anim: string;
  frames: number;
  frameMs: number;
  life: number;
  vx?: number;
  vy?: number;
  g?: number;
  bounce?: boolean;
  loop?: boolean;
  fadeMs?: number;
  delay?: number;
  scale?: number;
}

function makePool(scene: THREE.Scene, sheet: SpriteSheet, count: number, z: number): Particle[] {
  const items: Particle[] = [];
  const anim = Object.keys(sheet.anims)[0];
  for (let i = 0; i < count; i++) {
    const mesh = createSprite(sheet, { anchorX: 0.5, anchorY: 0.5, z });
    mesh.renderOrder = bandOrder(RENDER_BAND.fx);
    mesh.visible = false;
    scene.add(mesh);
    items.push({
      mesh, active: false, age: 0, life: 0, frameMs: 60, frames: 1, anim, loop: false,
      x: 0, y: 0, vx: 0, vy: 0, g: 0, bounce: false, bounced: false, fadeMs: 0, z,
    });
  }
  return items;
}

/** Take a free slot; when none is free, steal the oldest active one. */
function spawn(pool: Particle[], o: SpawnOpts): void {
  let slot = pool.find((p) => !p.active);
  if (!slot) {
    slot = pool[0];
    for (const p of pool) if (p.age > slot.age) slot = p;
  }
  slot.active = true;
  slot.age = -(o.delay ?? 0);
  slot.life = o.life;
  slot.frameMs = o.frameMs;
  slot.frames = o.frames;
  slot.anim = o.anim;
  slot.loop = o.loop ?? false;
  slot.x = o.x;
  slot.y = o.y;
  slot.vx = o.vx ?? 0;
  slot.vy = o.vy ?? 0;
  slot.g = o.g ?? 0;
  slot.bounce = o.bounce ?? false;
  slot.bounced = false;
  slot.fadeMs = o.fadeMs ?? 0;
  const m = slot.mesh;
  const sc = o.scale ?? 1;
  m.scale.set(sc, sc, 1);
  (m.material as THREE.MeshBasicMaterial).opacity = 1;
  m.position.set(o.x, o.y, slot.z);
  m.visible = slot.age >= 0;
  m.setFrame(o.anim, 0);
}

function step(pool: Particle[], dt: number): void {
  const s = dt / 1000;
  for (const p of pool) {
    if (!p.active) continue;
    p.age += dt;
    if (p.age >= p.life) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    if (p.age < 0) continue;
    p.mesh.visible = true;
    if (p.g !== 0) p.vy -= p.g * s;
    p.x += p.vx * s;
    p.y += p.vy * s;
    if (p.bounce && !p.bounced && p.vy < 0 && p.y <= GROUND_Y) {
      p.y = GROUND_Y;
      p.vy = -p.vy * 0.35;
      p.vx *= 0.6;
      p.bounced = true;
    }
    p.mesh.position.set(p.x, p.y, p.z);
    const idx = Math.floor(p.age / p.frameMs);
    p.mesh.setFrame(p.anim, p.loop ? idx % p.frames : Math.min(p.frames - 1, idx));
    if (p.fadeMs > 0) {
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (p.life - p.age) / p.fadeMs);
    }
  }
}

function disposePool(scene: THREE.Scene, pool: Particle[]): void {
  for (const p of pool) {
    scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.MeshBasicMaterial).dispose();
  }
}

export function createFXPool(scene: THREE.Scene, size = 64): {
  explode(x: number, y: number, kind?: FXKind): void;
  puff(x: number, y: number): void;
  spark(x: number, y: number): void;
  update(dt: number): void;
  /** Stop every live and delayed particle now (used when a new stage starts). */
  clear(): void;
  dispose(): void;
} {
  const k = Math.max(0.25, size / 64);
  const count = (n: number) => Math.max(2, Math.round(n * k));

  const sheetBig = bakeSheet('fx-boom-big', buildExplosionBig);
  const sheetSmall = bakeSheet('fx-boom-small', buildExplosionSmall);
  const sheetCyan = bakeSheet('fx-boom-cyan', buildExplosionCyan);
  const sheetDebris = bakeSheet('fx-debris', buildDebris);
  const sheetSpark = bakeSheet('fx-spark', buildSpark);
  const sheetSparkCyan = bakeSheet('fx-spark-cyan', buildSparkCyan);
  const sheetPuff = bakeSheet('fx-puff', buildPuff);

  const bigPool = makePool(scene, sheetBig, count(12), BOOM_Z);
  const smallPool = makePool(scene, sheetSmall, count(10), BOOM_Z);
  const cyanPool = makePool(scene, sheetCyan, count(6), BOOM_Z);
  const debrisPool = makePool(scene, sheetDebris, count(24), SHARD_Z);
  const sparkPool = makePool(scene, sheetSpark, count(32), SHARD_Z);
  const sparkCyanPool = makePool(scene, sheetSparkCyan, count(16), SHARD_Z);
  const puffPool = makePool(scene, sheetPuff, count(12), SHARD_Z);
  const all = [bigPool, smallPool, cyanPool, debrisPool, sparkPool, sparkCyanPool, puffPool];

  const rand = Math.random;

  function boom(pool: Particle[], frames: number, x: number, y: number, scale: number, delay = 0): void {
    spawn(pool, { x, y, anim: 'boom', frames, frameMs: BOOM_FRAME_MS, life: frames * BOOM_FRAME_MS, delay, scale });
  }

  function sparks(pool: Particle[], x: number, y: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const sp = speed * (0.5 + rand() * 0.6);
      spawn(pool, {
        x, y, anim: 'flick', frames: 2, frameMs: 60, loop: true,
        life: 260 + rand() * 160, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 2, g: 12,
      });
    }
  }

  function debris(x: number, y: number, n: number, delay = 0): void {
    for (let i = 0; i < n; i++) {
      spawn(debrisPool, {
        x, y, anim: 'spin', frames: 4, frameMs: 80, loop: true, delay,
        life: 900, vx: (rand() - 0.5) * 8, vy: 3 + rand() * 4, g: 22, bounce: true, fadeMs: 220,
      });
    }
  }

  function puffAt(x: number, y: number, delay = 0): void {
    spawn(puffPool, {
      x, y, anim: 'puff', frames: 4, frameMs: 70, delay, life: 300,
      vx: (rand() - 0.5) * 1.2, vy: 1 + rand() * 1.2, scale: 0.9 + rand() * 0.4,
    });
  }

  return {
    explode(x: number, y: number, kind: FXKind = 'default'): void {
      switch (kind) {
        case 'soldier':
          // small orange hit burst, no fireball
          sparks(sparkPool, x, y, 8, 5);
          puffAt(x, y);
          return;
        case 'rocket':
          // a 3-unit blast: a larger fireball than a turret's, a wide spray of sparks and debris
          boom(bigPool, 12, x, y, 1.6);
          boom(bigPool, 12, x + (rand() - 0.5), y + 0.5, 1.1, 90);
          debris(x, y, 8);
          sparks(sparkPool, x, y, 16, 9);
          puffAt(x, y, 60);
          return;
        case 'drone':
          boom(cyanPool, 9, x, y, 0.75);
          sparks(sparkCyanPool, x, y, 8, 7);
          debris(x, y, 2);
          return;
        case 'boss':
          // 8 staggered big blasts over ~1.2 s, spread across a 6 x 4 unit area
          for (let i = 0; i < 8; i++) {
            const bx = x + (rand() - 0.5) * 6;
            const by = y + (rand() - 0.5) * 4;
            const delay = i * 140 + rand() * 60;
            boom(bigPool, 12, bx, by, 0.85, delay);
            sparks(sparkPool, bx, by, 3, 6);
            debris(bx, by, 2, delay);
          }
          return;
        default:
          // turret, grenade, unknown: one large blast with debris and sparks
          boom(bigPool, 12, x, y, 0.72);
          debris(x, y, 4);
          sparks(sparkPool, x, y, 6, 7);
          puffAt(x, y, 60);
      }
    },

    // muzzle smoke: one small puff, rising
    puff(x: number, y: number): void {
      puffAt(x, y);
    },

    // shield clang: a small bright spark burst (3 sparks, no puff, no shake)
    spark(x: number, y: number): void {
      sparks(sparkPool, x, y, 3, 4);
    },

    update(dt: number): void {
      for (const pool of all) step(pool, dt);
    },

    clear(): void {
      for (const pool of all) {
        for (const p of pool) {
          p.active = false;
          p.mesh.visible = false;
        }
      }
    },

    dispose(): void {
      for (const pool of all) disposePool(scene, pool);
    },
  };
}

export function createBulletMeshPool(scene: THREE.Scene, size = 40): {
  /** Returns a free bullet mesh, or null when the pool is exhausted (the bullet is then not drawn). */
  acquire(kind?: BulletKind): THREE.Mesh | null;
  release(mesh: THREE.Mesh): void;
  dispose(): void;
} {
  const enemySheet = bakeSheet('fx-bullet-enemy', buildEnemyOrb);
  const enemyCount = Math.max(4, Math.round(size * 0.6));

  // Each player weapon has its own pool, so one weapon's shots never take another's slots.
  // Pistol and machine gun use `size`; the others use their table count.
  const pools = {} as Record<WeaponId, SpriteMesh[]>;
  for (const id of Object.keys(BULLET_LOOK) as WeaponId[]) {
    const look = BULLET_LOOK[id];
    const sheet = bakeSheet(look.key, look.build);
    const n = id === 'pistol' || id === 'machinegun' ? size : look.count;
    const pool: SpriteMesh[] = [];
    for (let i = 0; i < n; i++) {
      const m = createSprite(sheet, { anchorX: look.anchorX, anchorY: 0.5, z: 15 });
      m.renderOrder = bandOrder(RENDER_BAND.bullet);
      m.visible = false;
      scene.add(m);
      pool.push(m);
    }
    pools[id] = pool;
  }
  const playerPools = Object.values(pools);
  const enemyPool: SpriteMesh[] = [];
  for (let i = 0; i < enemyCount; i++) {
    const m = createSprite(enemySheet, { anchorX: 0.5, anchorY: 0.5, z: 15 });
    m.renderOrder = bandOrder(RENDER_BAND.bullet);
    m.visible = false;
    scene.add(m);
    enemyPool.push(m);
  }

  return {
    acquire(kind: BulletKind = 'pistol'): THREE.Mesh | null {
      const pool = kind === 'enemy' ? enemyPool : pools[kind];
      const mesh = pool.find((m) => !m.visible);
      if (!mesh) return null; // never share a mesh that a live bullet still uses
      mesh.visible = true;
      mesh.scale.set(1, 1, 1);
      if (kind === 'enemy') mesh.setFrame('orb', Math.random() < 0.5 ? 0 : 1);
      return mesh;
    },
    release(mesh: THREE.Mesh): void {
      mesh.visible = false;
      mesh.rotation.z = 0;
      mesh.scale.set(1, 1, 1);
    },
    dispose(): void {
      for (const m of [...playerPools.flat(), ...enemyPool]) {
        scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.MeshBasicMaterial).dispose();
      }
    },
  };
}
