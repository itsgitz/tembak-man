import { test, expect, describe } from 'bun:test';
import * as THREE from 'three';
import { Pix } from './pix.js';
import { bakeSheet, createSprite, pixTexture, PX_PER_UNIT } from './sprite.js';

const solid = (w: number, h: number, c: number) => new Pix(w, h).rect(0, 0, w, h, c);

describe('bakeSheet', () => {
  test('packs anims as rows with padding and reports counts and frame size', () => {
    const sheet = bakeSheet('test-pack', () => ({
      idle: [solid(4, 4, 0xff0000), solid(4, 4, 0x00ff00)],
      run: [solid(4, 4, 0x0000ff), solid(4, 4, 0xffffff), solid(4, 4, 0x000000)],
    }));
    expect(sheet.frameW).toBe(4);
    expect(sheet.frameH).toBe(4);
    expect(sheet.anims).toEqual({ idle: 2, run: 3 });
    expect(sheet.atlasW).toBe(1 + 3 * 5);
    expect(sheet.atlasH).toBe(1 + 2 * 5);
    expect(sheet.texture).toBeInstanceOf(THREE.DataTexture);
    expect(sheet.texture.magFilter).toBe(THREE.NearestFilter);
    expect(sheet.texture.minFilter).toBe(THREE.NearestFilter);
    expect(sheet.texture.generateMipmaps).toBe(false);
    expect(sheet.texture.colorSpace).toBe(THREE.SRGBColorSpace);
  });

  test('is cached by key', () => {
    let calls = 0;
    const build = () => { calls++; return { a: [solid(2, 2, 0xffffff)] }; };
    const s1 = bakeSheet('test-cache', build);
    const s2 = bakeSheet('test-cache', build);
    expect(s1).toBe(s2);
    expect(calls).toBe(1);
  });

  test('rejects frames of mixed size', () => {
    expect(() => bakeSheet('test-mixed', () => ({
      a: [solid(2, 2, 0xffffff), solid(3, 2, 0xffffff)],
    }))).toThrow();
  });

  test('uvRect wraps indices and maps the first frame near the top-left of the atlas', () => {
    const sheet = bakeSheet('test-uv', () => ({
      a: [solid(4, 4, 0xff0000), solid(4, 4, 0x00ff00)],
      b: [solid(4, 4, 0x0000ff)],
    }));
    const r0 = sheet.uvRect('a', 0);
    expect(r0.u0).toBeCloseTo(1 / sheet.atlasW);
    expect(r0.u1).toBeCloseTo(5 / sheet.atlasW);
    // top row of the image has the highest v
    expect(r0.v1).toBeCloseTo(1 - 1 / sheet.atlasH);
    expect(r0.v0).toBeCloseTo(1 - 5 / sheet.atlasH);
    expect(sheet.uvRect('a', 2)).toEqual(sheet.uvRect('a', 0));
    expect(sheet.uvRect('a', -1)).toEqual(sheet.uvRect('a', 1));
  });

  test('texture row 0 is the image bottom: top-row colour lands at highest v', () => {
    const top = new Pix(2, 2).px(0, 0, 0xff0000).px(1, 0, 0xff0000);
    const sheet = bakeSheet('test-orient', () => ({ a: [top] }));
    const data = sheet.texture.image.data as Uint8Array;
    const rowBytes = sheet.atlasW * 4;
    // the top frame row is atlas row (1); in data it is at index atlasH-1-1
    const dataRow = sheet.atlasH - 1 - 1;
    expect(data[dataRow * rowBytes + 1 * 4]).toBe(255);
    expect(data[dataRow * rowBytes + 1 * 4 + 1]).toBe(0);
    // bottom row of the frame is transparent
    expect(data[(sheet.atlasH - 1 - 2) * rowBytes + 1 * 4 + 3]).toBe(0);
  });
});

describe('createSprite', () => {
  test('is a normal Mesh with a sized plane and a shared, non-depth-writing material', () => {
    const sheet = bakeSheet('test-mesh', () => ({ a: [solid(16, 32, 0xffffff)] }));
    const s = createSprite(sheet);
    expect(s.isMesh).toBe(true);
    const params = (s.geometry as THREE.PlaneGeometry).parameters;
    expect(params.width).toBeCloseTo(16 / PX_PER_UNIT);
    expect(params.height).toBeCloseTo(32 / PX_PER_UNIT);
    const mat = s.material as THREE.MeshBasicMaterial;
    expect(mat.map).toBe(sheet.texture);
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.side).toBe(THREE.DoubleSide);
    expect(mat.userData.sharedMap).toBe(true);
  });

  test('default anchor puts the bottom-centre at the local origin', () => {
    const sheet = bakeSheet('test-anchor', () => ({ a: [solid(16, 32, 0xffffff)] }));
    const s = createSprite(sheet);
    const pos = s.geometry.getAttribute('position');
    let minY = Infinity;
    let maxY = -Infinity;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      minY = Math.min(minY, pos.getY(i));
      maxY = Math.max(maxY, pos.getY(i));
      minX = Math.min(minX, pos.getX(i));
      maxX = Math.max(maxX, pos.getX(i));
    }
    expect(minY).toBeCloseTo(0);
    expect(maxY).toBeCloseTo(2);
    expect(minX).toBeCloseTo(-0.5);
    expect(maxX).toBeCloseTo(0.5);
  });

  test('setFrame rewrites UVs only on change and wraps the index', () => {
    const sheet = bakeSheet('test-setframe', () => ({
      a: [solid(4, 4, 0xff0000), solid(4, 4, 0x00ff00)],
    }));
    const s = createSprite(sheet);
    const uv = s.geometry.getAttribute('uv');
    s.setFrame('a', 1);
    const r = sheet.uvRect('a', 1);
    expect(uv.getX(0)).toBeCloseTo(r.u0);
    expect(uv.getY(0)).toBeCloseTo(r.v1);
    expect(uv.getX(3)).toBeCloseTo(r.u1);
    expect(uv.getY(3)).toBeCloseTo(r.v0);
    s.setFrame('a', 3); // wraps to 1, no change
    expect(uv.getX(0)).toBeCloseTo(r.u0);
  });

  test('setFrame throws on an unknown anim', () => {
    const sheet = bakeSheet('test-unknown', () => ({ a: [solid(2, 2, 0xffffff)] }));
    const s = createSprite(sheet);
    expect(() => s.setFrame('nope', 0)).toThrow();
  });
});

describe('pixTexture', () => {
  test('makes a repeat-wrapped nearest texture with row 0 at the image bottom', () => {
    const p = new Pix(2, 2).px(0, 0, 0x00ff00);
    const t = pixTexture(p, { repeat: [3, 1] });
    expect(t.wrapS).toBe(THREE.RepeatWrapping);
    expect(t.repeat.x).toBe(3);
    const data = t.image.data as Uint8Array;
    // top-left pixel is at data row 1 (flipped), column 0
    expect(data[1 * 2 * 4 + 1]).toBe(255);
  });
});
