import { RENDER_BAND, bandOrder } from './render-bands.js';
import * as THREE from 'three';
import { Pix, RAMPS } from '../pixel/pix.js';
import { pixTexture } from '../pixel/sprite.js';

// End-of-stage bunker gate. Hitbox 2 x 4 units, origin at the hitbox bottom-centre.
// The art is 56 x 76 px (3.5 x 4.75 units), so it stands on the origin and overhangs the hitbox.

const GATE_W = 56;
const GATE_H = 76;
const CONCRETE = [0x1e1c2a, 0x34303e, 0x4e4a5a, 0x6e6a7a, 0x8e8a98] as const;
const STEEL = RAMPS.gunmetal;
const HAZARD_Y = 0xf0c040;
const HAZARD_K = 0x1a1a22;

let cachedTex: THREE.DataTexture | null = null;

/** Pixel art for the gate. Exported for previews and tests. */
export function bakeGatePix(): Pix {
  const p = new Pix(GATE_W, GATE_H);
  // roof slab, trapezoid with a dark soffit
  p.poly([[1, 18], [10, 8], [46, 8], [55, 18]], [...CONCRETE], { shade: 3 });
  p.rect(0, 16, GATE_W, 3, CONCRETE[1]);
  p.rect(2, 18, GATE_W - 4, 2, CONCRETE[0]);
  // bunker body with vertical tone
  for (let y = 20; y < GATE_H; y++) {
    const t = (y - 20) / (GATE_H - 20);
    const c = t < 0.2 ? CONCRETE[3] : t < 0.7 ? CONCRETE[2] : CONCRETE[1];
    p.rect(0, y, GATE_W, 1, c);
  }
  // rust seeps and cracks
  for (let i = 0; i < 9; i++) {
    p.px(4 + i * 5, 26 + ((i * 7) % 20), CONCRETE[0]);
  }
  p.line(8, 40, 13, 54, CONCRETE[0]);
  p.line(46, 36, 50, 46, CONCRETE[0]);
  // steel gate frame and door
  p.rect(14, 30, 28, 44, 0x0c0c14);
  p.rect(16, 32, 24, 42, STEEL[1]);
  for (let y = 36; y < 72; y += 6) p.rect(16, y, 24, 1, STEEL[2]);
  p.rect(27, 32, 2, 42, STEEL[0]);
  for (const [rx, ry] of [[18, 34], [36, 34], [18, 70], [36, 70]]) p.px(rx, ry, STEEL[4]);
  // rust bleed on the door
  for (let i = 0; i < 6; i++) p.px(20 + i * 3, 46 + (i % 3) * 4, RAMPS.rust[2]);
  // hazard stripe above the door
  for (let x = 14; x < 42; x++) {
    for (let y = 26; y < 29; y++) {
      p.px(x, y, ((x + y) >> 1) & 1 ? HAZARD_Y : HAZARD_K);
    }
  }
  // warning lamp on the roof, red glow with a hot core
  p.ellipse(28, 4, 3, 3, RAMPS.redGlow);
  p.px(28, 3, 0xfff4a0);
  p.px(27, 2, 0xffd0a0, 190);
  // arrow sign on the left wall: yellow board, black arrow pointing right
  p.rect(4, 22, 9, 9, HAZARD_Y);
  p.rect(4, 22, 9, 1, 0xfff0b0);
  p.poly([[5, 26], [9, 26], [9, 24], [12, 27], [9, 30], [9, 28], [5, 28]], [HAZARD_K, HAZARD_K, HAZARD_K, HAZARD_K, HAZARD_K], { shade: 0 });
  // rivets on the corners of the body
  for (const [rx, ry] of [[2, 22], [53, 22], [2, 70], [53, 70]]) p.px(rx, ry, CONCRETE[4]);
  return p.outline(0x0c0a10);
}

function gateTexture(): THREE.DataTexture {
  if (!cachedTex) cachedTex = pixTexture(bakeGatePix());
  return cachedTex;
}

export function createEndGateMesh(): THREE.Group {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(GATE_W / 16, GATE_H / 16);
  // origin at the bottom centre: move the plane up by half its height
  geo.translate(0, GATE_H / 16 / 2, 0);
  const mat = new THREE.MeshBasicMaterial({
    map: gateTexture(),
    transparent: true,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  mat.userData.sharedMap = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = bandOrder(RENDER_BAND.gate);
  group.add(mesh);
  group.position.z = 14;
  return group;
}
