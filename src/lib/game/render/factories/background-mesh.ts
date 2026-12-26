import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { StageTheme } from '../../stages/types.js';
import { pixTexture } from '../pixel/sprite.js';
import { bakeScenery } from './scenery-layers.js';
import { TILE_W, TOP_Y } from './scenery-primitives.js';

// Pixel scenery. Every layer is one camera-locked plane, 48 units wide (covers ultra-wide
// screens), whose texture offset scrolls the seamless tile. Screen offset = factor * cameraX.
// Positions and offsets snap to 1/16 unit (one texel), so the pixels stay crisp.

export interface BackgroundLayer {
  group: THREE.Group;
  factor: number;
}

export interface Background {
  layers: BackgroundLayer[];
  skyMesh: THREE.Mesh;
  setTheme(theme: StageTheme): void;
  update(cameraX: number, cameraY: number, dt?: number): void;
  dispose(): void;
}

const PLANE_W = 48;
const TILE_UNITS = TILE_W / 16;
const BOTTOM_Y = -4;
const LAYER_H = TOP_Y - BOTTOM_Y; // 18 units = 288 px
const LAYER_CY = (TOP_Y + BOTTOM_Y) / 2;
const SKY_H = 15; // y -2..13: the visible frustum
const SKY_CY = 5.5;
const SKY_Z = -20;
const TILE_W_UNITS = TILE_W / 16;
const TILE_H_UNITS = 18;

interface RuntimeLayer {
  group: THREE.Group;
  factor: number;
  tex: THREE.DataTexture;
  driftPerMs: number;
  fallPerMs: number;
  drift: number;
  fall: number;
}

interface ThemeRuntime {
  root: THREE.Group;
  sky: THREE.Mesh;
  clear: number;
  layers: RuntimeLayer[];
}

export function createBackground(scene: THREE.Scene, _frustumHeight: number, _aspect: number): Background {
  const built = new Map<StageTheme, ThemeRuntime>();
  let active: ThemeRuntime | null = null;

  function build(theme: StageTheme): ThemeRuntime {
    const set = bakeScenery(theme);
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    const skyMat = new THREE.MeshBasicMaterial({
      map: pixTexture(set.sky),
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(PLANE_W, SKY_H), skyMat);
    skyMesh.position.y = SKY_CY;
    const skyGroup = new THREE.Group();
    skyGroup.position.z = SKY_Z;
    skyGroup.add(skyMesh);
    root.add(skyGroup);

    const layers = set.layers.map((l) => {
      const tex = pixTexture(l.pix, { repeat: [PLANE_W / TILE_UNITS, 1] });
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.01,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PLANE_W, LAYER_H), mat);
      mesh.position.y = LAYER_CY;
      // foreground silhouettes and front snow draw over every actor; other layers stay at background order
      if (l.id === 'fg' || l.id === 'snow-front') mesh.renderOrder = bandOrder(RENDER_BAND.foreground);
      const group = new THREE.Group();
      group.position.z = l.z;
      group.add(mesh);
      root.add(group);
      return {
        group, factor: l.k, tex,
        driftPerMs: l.driftPerMs ?? 0,
        fallPerMs: l.fallPerMs ?? 0,
        drift: 0,
        fall: 0,
      };
    });

    return { root, sky: skyMesh, clear: set.clear, layers };
  }

  // Default theme is built up front so the first frame always has scenery.
  const bg: Background = {
    layers: [],
    skyMesh: new THREE.Mesh(),

    setTheme(theme: StageTheme): void {
      let next = built.get(theme);
      if (!next) {
        next = build(theme);
        built.set(theme, next);
      }
      if (active) active.root.visible = false;
      active = next;
      active.root.visible = true;
      scene.background = new THREE.Color(next.clear);
      bg.layers = next.layers.map((l) => ({ group: l.group, factor: l.factor }));
      bg.skyMesh = next.sky;
    },

    update(cameraX: number, _cameraY: number, dt = 16): void {
      if (!active) return;
      const snapX = Math.round(cameraX * 16) / 16;
      active.sky.parent!.position.x = snapX;
      for (const layer of active.layers) {
        layer.group.position.x = snapX;
        if (layer.driftPerMs) layer.drift = (layer.drift + dt * layer.driftPerMs) % TILE_UNITS;
        if (layer.fallPerMs) layer.fall = (layer.fall + dt * layer.fallPerMs) % TILE_H_UNITS;
        const shift = Math.round(layer.factor * cameraX * 16) / 16 + layer.drift;
        layer.tex.offset.x = (shift - PLANE_W / 2) / TILE_UNITS;
        if (layer.fallPerMs) layer.tex.offset.y = layer.fall / TILE_H_UNITS;
      }
    },

    dispose(): void {
      for (const rt of built.values()) {
        rt.root.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            const mat = child.material as THREE.MeshBasicMaterial;
            mat.map?.dispose();
            mat.dispose();
          }
        });
        scene.remove(rt.root);
      }
      built.clear();
      active = null;
    },
  };

  bg.setTheme('jungle');
  return bg;
}
