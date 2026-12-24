import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { Pix } from '../pixel/pix.js';
import { pixTexture } from '../pixel/sprite.js';

// Pooled blob shadows: dark, dithered pixel ellipses under characters.
// Cheaper and more arcade-correct than shadow mapping for an ortho scene.

export interface ShadowPool {
  acquire(id: number, scale?: number): void;
  release(id: number): void;
  /** Position shadow for entity id; heightAboveGround shrinks + fades it. */
  place(id: number, x: number, groundY: number, heightAboveGround: number): void;
  /** Hide shadow for entity id (no terrain below, e.g. over a pit). Keeps the slot. */
  hide(id: number): void;
  dispose(): void;
}

const SHADOW_Z = 10.6; // just in front of terrain (z=10), behind actors (z=15)
const SHADOW_W = 18; // px = 1.125 units
const SHADOW_H = 6; // px = 0.375 units
const SHADOW_COLOUR = 0x0a0610;

/** Pixel ellipse with a dithered rim. Alpha comes from the pixels, the material opacity scales it. */
export function bakeShadowPix(): Pix {
  const p = new Pix(SHADOW_W, SHADOW_H);
  const cx = SHADOW_W / 2;
  const cy = SHADOW_H / 2;
  const rx = SHADOW_W / 2;
  const ry = SHADOW_H / 2;
  for (let y = 0; y < SHADOW_H; y++) {
    for (let x = 0; x < SHADOW_W; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      // full alpha in the core, checker-dithered alpha in the rim
      if (d2 > 0.6) {
        if (((x + y) & 1) === 0) p.px(x, y, SHADOW_COLOUR, 255);
      } else {
        p.px(x, y, SHADOW_COLOUR, 255);
      }
    }
  }
  return p;
}

export function createShadowPool(scene: THREE.Scene, size = 16): ShadowPool {
  const geo = new THREE.PlaneGeometry(SHADOW_W / 16, SHADOW_H / 16);
  const tex = pixTexture(bakeShadowPix());
  const free: THREE.Mesh[] = [];
  const used = new Map<number, { mesh: THREE.Mesh; baseScale: number }>();

  for (let i = 0; i < size; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.position.z = SHADOW_Z;
    mesh.renderOrder = bandOrder(RENDER_BAND.terrain, 1);
    scene.add(mesh);
    free.push(mesh);
  }

  return {
    acquire(id: number, scale = 1): void {
      if (used.has(id)) return;
      const mesh = free.pop();
      if (!mesh) return; // pool exhausted: skip gracefully
      mesh.visible = true;
      used.set(id, { mesh, baseScale: scale });
    },

    release(id: number): void {
      const entry = used.get(id);
      if (!entry) return;
      entry.mesh.visible = false;
      used.delete(id);
      free.push(entry.mesh);
    },

    place(id: number, x: number, groundY: number, heightAboveGround: number): void {
      const entry = used.get(id);
      if (!entry) return;
      entry.mesh.visible = true;
      const h = Math.max(0, heightAboveGround);
      // higher = smaller + fainter
      const shrink = Math.max(0.35, 1 - h * 0.08);
      entry.mesh.position.x = x;
      entry.mesh.position.y = groundY + 0.06;
      entry.mesh.scale.set(entry.baseScale * shrink, shrink, 1);
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.max(0.25, 1 - h * 0.07);
    },

    hide(id: number): void {
      const entry = used.get(id);
      if (entry) entry.mesh.visible = false;
    },

    dispose(): void {
      for (const m of free) { scene.remove(m); (m.material as THREE.MeshBasicMaterial).dispose(); }
      for (const { mesh } of used.values()) { scene.remove(mesh); (mesh.material as THREE.MeshBasicMaterial).dispose(); }
      geo.dispose();
      tex.dispose();
      used.clear();
      free.length = 0;
    },
  };
}
