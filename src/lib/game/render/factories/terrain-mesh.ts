import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import type { GroundSegment, Platform } from '../../stages/types.js';
import type { StageTheme } from '../../stages/types.js';
import { pixTexture } from '../pixel/sprite.js';
import type { Pix } from '../pixel/pix.js';
import { terrainFrames, GROUND_H, EDGE_W, PLAT_W, PLAT_H, UNDER_H, CAP_W } from './terrain-frames.js';

// Terrain is unlit pixel art on planes. Each plane's UVs are scaled so one texel is exactly
// 1/16 unit (16 px per unit), whatever the plane's size. Textures are shared per theme and
// flagged sharedMap, so deepDispose frees only geometry and material.

// visual only: ground top stays at seg.y + seg.height (collision unchanged); the body extends down past the screen
const GROUND_VISUAL_BOTTOM_Y = -4;
/** grass lip rises this far above the walkable top (4 px) */
const GROUND_LIP = 4 / 16;
const UNIT = 16;

const texCache = new Map<string, THREE.DataTexture>();

function texFor(theme: StageTheme, name: keyof ReturnType<typeof terrainFrames>): THREE.DataTexture {
  const key = `${theme}:${name}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const pix: Pix = terrainFrames(theme)[name];
  const tex = pixTexture(pix);
  texCache.set(key, tex);
  return tex;
}

/** Plane of world size w x h that shows the tile at 16 px per unit. */
function tiledPlane(tex: THREE.DataTexture, w: number, h: number, tileW: number, tileH: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const su = w / (tileW / UNIT);
  const sv = h / (tileH / UNIT);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.01,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  mat.userData.sharedMap = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = bandOrder(RENDER_BAND.terrain);
  return mesh;
}

export function createGroundMesh(seg: GroundSegment, theme: StageTheme = 'jungle'): THREE.Group {
  const top = seg.y + seg.height;
  const plateTop = top + GROUND_LIP;
  const h = plateTop - GROUND_VISUAL_BOTTOM_Y;
  const group = new THREE.Group();
  const gTex = texFor(theme, 'ground');
  const body = tiledPlane(gTex, seg.width, h, 128, GROUND_H);
  group.add(body);

  // pit side faces at both ends of the segment
  const edgeTex = texFor(theme, 'groundEdge');
  const edgeW = EDGE_W / UNIT;
  for (const sx of [-seg.width / 2 + edgeW / 2, seg.width / 2 - edgeW / 2]) {
    const edge = tiledPlane(edgeTex, edgeW, h, EDGE_W, GROUND_H);
    edge.position.x = sx;
    group.add(edge);
  }

  group.position.set(seg.x + seg.width / 2, (plateTop + GROUND_VISUAL_BOTTOM_Y) / 2, 10);
  return group;
}

export function createPlatformMesh(p: Platform, theme: StageTheme = 'jungle'): THREE.Group {
  const group = new THREE.Group();
  const body = tiledPlane(texFor(theme, 'platform'), p.width, p.height, PLAT_W, PLAT_H);
  group.add(body);

  // rounded end caps, one per side
  const capW = CAP_W / UNIT;
  const capL = tiledPlane(texFor(theme, 'capL'), capW, p.height, CAP_W, PLAT_H);
  capL.position.x = -p.width / 2 + capW / 2;
  const capR = tiledPlane(texFor(theme, 'capR'), capW, p.height, CAP_W, PLAT_H);
  capR.position.x = p.width / 2 - capW / 2;
  group.add(capL, capR);

  // hanging vines or truss underside, hangs below the walkable slab (visual only)
  const under = tiledPlane(texFor(theme, 'platformUnder'), p.width, UNDER_H / UNIT, PLAT_W, UNDER_H);
  under.position.y = -p.height / 2 - (UNDER_H / UNIT) / 2;
  group.add(under);

  group.position.set(p.x + p.width / 2, p.y + p.height / 2, 10);
  return group;
}

export function createBackgroundRect(
  width: number, height: number,
  color: number, z: number,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(width / 2, height / 2, z);
  return mesh;
}
