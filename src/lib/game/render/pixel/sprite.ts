import * as THREE from 'three';
import { Pix, PX_PER_UNIT } from './pix.js';

export { PX_PER_UNIT };

// Pixel-art sprite layer on top of Three.js. Presentation only (render/).
// One world unit = PX_PER_UNIT pixels. Sprites are authored facing RIGHT;
// flip the group with scale.x = -1 (materials must be DoubleSide).

const PADDING = 1;

export interface SpriteSheet {
  readonly key: string;
  readonly texture: THREE.DataTexture;
  readonly frameW: number;
  readonly frameH: number;
  /** anim name -> frame count */
  readonly anims: Record<string, number>;
  readonly atlasW: number;
  readonly atlasH: number;
  /** UV rectangle for anim frame (index wraps). v = 0 at bottom of the image, as in three.js. */
  uvRect(anim: string, index: number): { u0: number; v0: number; u1: number; v1: number };
}

export interface SpriteOptions {
  /** Fraction of frame width from the left edge. Default 0.5 (centre). */
  anchorX?: number;
  /** Fraction of frame height measured from the TOP edge. Default 1 (bottom edge). */
  anchorY?: number;
  z?: number;
}

export interface SpriteMesh extends THREE.Mesh {
  readonly sheet: SpriteSheet;
  /** Rewrites this sprite's UVs only when the frame actually changes. Index wraps. */
  setFrame(anim: string, index: number): void;
}

const sheetCache = new Map<string, SpriteSheet>();

/**
 * Packs all frames into one atlas (rows = anims, 1px padding) and returns a cached sheet.
 * All frames in one sheet must share the same size; this is asserted.
 */
export function bakeSheet(key: string, build: () => Record<string, Pix[]>): SpriteSheet {
  const cached = sheetCache.get(key);
  if (cached) return cached;

  const frames = build();
  const names = Object.keys(frames);
  if (names.length === 0) throw new Error(`bakeSheet(${key}): no anims`);

  const first = frames[names[0]][0];
  if (!first) throw new Error(`bakeSheet(${key}): anim ${names[0]} has no frames`);
  const fw = first.w;
  const fh = first.h;

  let maxFrames = 0;
  for (const name of names) {
    const list = frames[name];
    if (list.length === 0) throw new Error(`bakeSheet(${key}): anim ${name} has no frames`);
    maxFrames = Math.max(maxFrames, list.length);
    for (const f of list) {
      if (f.w !== fw || f.h !== fh) {
        throw new Error(`bakeSheet(${key}): frame in ${name} is ${f.w}x${f.h}, expected ${fw}x${fh}`);
      }
    }
  }

  const atlasW = PADDING + maxFrames * (fw + PADDING);
  const atlasH = PADDING + names.length * (fh + PADDING);
  // top-down atlas first, then written bottom-up so the texture's row 0 is the image bottom
  const topDown = new Uint8Array(atlasW * atlasH * 4);
  const anims: Record<string, number> = {};
  const rowOf = new Map<string, number>();

  names.forEach((name, row) => {
    anims[name] = frames[name].length;
    rowOf.set(name, row);
    frames[name].forEach((f, col) => {
      const ox = PADDING + col * (fw + PADDING);
      const oy = PADDING + row * (fh + PADDING);
      for (let y = 0; y < fh; y++) {
        const srcStart = y * fw * 4;
        const dstStart = ((oy + y) * atlasW + ox) * 4;
        topDown.set(f.data.subarray(srcStart, srcStart + fw * 4), dstStart);
      }
    });
  });

  const data = new Uint8Array(atlasW * atlasH * 4);
  for (let y = 0; y < atlasH; y++) {
    const srcRow = (atlasH - 1 - y) * atlasW * 4;
    data.set(topDown.subarray(srcRow, srcRow + atlasW * 4), y * atlasW * 4);
  }

  const texture = new THREE.DataTexture(data, atlasW, atlasH, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.needsUpdate = true;

  const sheet: SpriteSheet = {
    key,
    texture,
    frameW: fw,
    frameH: fh,
    anims,
    atlasW,
    atlasH,
    uvRect(anim, index) {
      const row = rowOf.get(anim);
      const count = anims[anim];
      if (row === undefined) throw new Error(`sprite sheet ${key}: unknown anim '${anim}'`);
      const i = ((index % count) + count) % count;
      const x = PADDING + i * (fw + PADDING);
      const y = PADDING + row * (fh + PADDING);
      return {
        u0: x / atlasW,
        u1: (x + fw) / atlasW,
        v1: 1 - y / atlasH,
        v0: 1 - (y + fh) / atlasH,
      };
    },
  };
  sheetCache.set(key, sheet);
  return sheet;
}

class SpriteMeshImpl extends THREE.Mesh implements SpriteMesh {
  readonly sheet: SpriteSheet;
  private curAnim = '';
  private curIndex = -1;

  constructor(sheet: SpriteSheet, opts: SpriteOptions) {
    const anchorX = opts.anchorX ?? 0.5;
    const anchorY = opts.anchorY ?? 1;
    const w = sheet.frameW / PX_PER_UNIT;
    const h = sheet.frameH / PX_PER_UNIT;
    const geo = new THREE.PlaneGeometry(w, h);
    // move the anchor point (measured from the top-left corner of the plane) to the origin
    geo.translate(-(anchorX * w - w / 2), anchorY * h - h / 2, 0);

    const mat = new THREE.MeshBasicMaterial({
      map: sheet.texture,
      transparent: true,
      alphaTest: 0.01,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    mat.userData.sharedMap = true;
    super(geo, mat);
    this.sheet = sheet;
    if (opts.z !== undefined) this.position.z = opts.z;
  }

  setFrame(anim: string, index: number): void {
    const count = this.sheet.anims[anim];
    if (count === undefined) throw new Error(`sprite sheet ${this.sheet.key}: unknown anim '${anim}'`);
    const i = ((index % count) + count) % count;
    if (anim === this.curAnim && i === this.curIndex) return;
    this.curAnim = anim;
    this.curIndex = i;
    const r = this.sheet.uvRect(anim, i);
    const uv = this.geometry.getAttribute('uv') as THREE.BufferAttribute;
    // PlaneGeometry vertex order: top-left, top-right, bottom-left, bottom-right
    uv.setXY(0, r.u0, r.v1);
    uv.setXY(1, r.u1, r.v1);
    uv.setXY(2, r.u0, r.v0);
    uv.setXY(3, r.u1, r.v0);
    uv.needsUpdate = true;
  }
}

/** Creates a sprite mesh with its own geometry and material. The texture is shared. */
export function createSprite(sheet: SpriteSheet, opts: SpriteOptions = {}): SpriteMesh {
  const sprite = new SpriteMeshImpl(sheet, opts);
  const first = Object.keys(sheet.anims)[0];
  if (first !== undefined) sprite.setFrame(first, 0);
  return sprite;
}

/** Static pixel texture for tiles and backgrounds. Nearest filtering, no mipmaps, optional repeat. */
export function pixTexture(pix: Pix, opts: { repeat?: [number, number] } = {}): THREE.DataTexture {
  const data = new Uint8Array(pix.w * pix.h * 4);
  for (let y = 0; y < pix.h; y++) {
    const srcRow = (pix.h - 1 - y) * pix.w * 4;
    data.set(pix.data.subarray(srcRow, srcRow + pix.w * 4), y * pix.w * 4);
  }
  const tex = new THREE.DataTexture(data, pix.w, pix.h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.needsUpdate = true;
  return tex;
}
