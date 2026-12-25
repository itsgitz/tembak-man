import { Pix } from '../game/render/pixel/pix.js';
import { bakeScenery, SKY_W } from '../game/render/factories/scenery-layers.js';
import { terrainFrames, GROUND_W, GROUND_H } from '../game/render/factories/terrain-frames.js';
import { buildBlast } from '../game/render/factories/fx-frames.js';
import { buildPlayerFrames } from '../game/render/factories/player-frames.js';
import type { HeroId } from '../game/heroes.js';
import { buildSoldierFrames } from '../game/render/factories/soldier-frames.js';
import { buildBossCompositeFrames } from '../game/render/factories/boss-frames.js';
import { buildLogo } from './logo-font.js';
import { flipped, upscale } from './scale.js';

// Title key art, 480x270 (16:9). Built from the real game art builders. Presentation only.
// Built once per session by getTitleArt(); the menu only copies the cached pixels.

export const ART_W = 480;
export const ART_H = 270;

/** Top third of the frame, where the logo sits. Darkened so the lettering reads. */
const TOP_THIRD = 90;
/** Logo top in art px: centred in the darkened top third (logo is 54 px tall at scale 3). */
const LOGO_Y = 18;
/** Ground top line in art px. Hero, soldiers and tank stand on it. */
const GROUND_TOP = 246;
/** Head centre column in a full-body hero frame (96 px wide). */
const HEAD_COL = 47;
/** Industrial layers keep their ground at tile row 208; shift so it lands on GROUND_TOP. */
const LAYER_ROW_OFFSET = 208 - GROUND_TOP;

/** Copy an industrial layer tile across the frame, wrapping horizontally. */
function blitLayer(dst: Pix, tile: Pix, shiftX: number): void {
  for (let y = 0; y < ART_H; y++) {
    const ty = y + LAYER_ROW_OFFSET;
    if (ty < 0 || ty >= tile.h) continue;
    for (let x = 0; x < ART_W; x++) {
      const tx = (((x + shiftX) % tile.w) + tile.w) % tile.w;
      const si = (ty * tile.w + tx) * 4;
      const a = tile.data[si + 3];
      if (a === 0) continue;
      dst.px(x, y, (tile.data[si] << 16) | (tile.data[si + 1] << 8) | tile.data[si + 2], a);
    }
  }
}

/** Sky: centre-crop the 768-wide camera-locked sky, fill below it with the clear colour. */
function paintSky(dst: Pix, sky: Pix, clear: number): void {
  const off = Math.floor((SKY_W - ART_W) / 2);
  for (let y = 0; y < ART_H; y++) {
    for (let x = 0; x < ART_W; x++) {
      if (y >= sky.h) {
        dst.px(x, y, clear);
        continue;
      }
      const si = (y * sky.w + off + x) * 4;
      dst.px(x, y, (sky.data[si] << 16) | (sky.data[si + 1] << 8) | sky.data[si + 2]);
    }
  }
}

/** Darken rows 0..TOP_THIRD: solid in the upper part, a checker dither into the lower edge. */
function darkenTopThird(p: Pix): void {
  const solid = 0.7;
  for (let y = 0; y < TOP_THIRD; y++) {
    const edge = y >= TOP_THIRD - 12;
    for (let x = 0; x < p.w; x++) {
      if (edge && (x + y) % 2 !== 0) continue;
      const i = (y * p.w + x) * 4;
      p.data[i] *= solid;
      p.data[i + 1] *= solid;
      p.data[i + 2] *= solid;
    }
  }
}

/** Ground strip: the terrain texture tiled from GROUND_TOP to the bottom edge. */
function paintGround(dst: Pix, ground: Pix): void {
  for (let y = GROUND_TOP; y < ART_H; y++) {
    const gy = y - GROUND_TOP;
    if (gy >= GROUND_H) break;
    for (let x = 0; x < ART_W; x++) {
      const gx = ((x % GROUND_W) + GROUND_W) % GROUND_W;
      const si = (gy * ground.w + gx) * 4;
      if (ground.data[si + 3] === 0) continue;
      dst.px(x, y, (ground.data[si] << 16) | (ground.data[si + 1] << 8) | ground.data[si + 2]);
    }
  }
}

/** Build the title frame. Pure: no DOM, no three.js in this module's own code. */
export function buildTitleArt(): Pix {
  const set = bakeScenery('industrial');
  const p = new Pix(ART_W, ART_H);
  paintSky(p, set.sky, set.clear);
  for (const layer of set.layers) {
    if (layer.id === 'fg') continue;
    blitLayer(p, layer.pix, Math.round(layer.k * 40));
  }
  darkenTopThird(p);

  paintGround(p, terrainFrames('industrial').ground);

  // two fireballs behind the tank (2x), from the real blast builder, above the hull
  const blast = buildBlast(56, 12, 1001, false);
  p.blit(upscale(blast[1], 2), 232, 70);
  p.blit(upscale(blast[3], 2), 330, 84);

  // war truck at 2x, right side, facing left (authored right, so mirrored); phase 2 damage
  const truck = upscale(flipped(buildBossCompositeFrames('truk').phase2[0]), 2);
  p.blit(truck, ART_W - truck.w + 30, GROUND_TOP + 4 - truck.h);

  // two grunts at 1x, facing left toward the hero, standing in front of the truck
  const grunt = flipped(buildSoldierFrames().aim[0]);
  p.blit(grunt, 300, GROUND_TOP - 4 - grunt.h);
  p.blit(grunt, 372, GROUND_TOP - 4 - grunt.h);

  // the three heroes at 3x, faces side by side above the START button; kurir fires at the truck
  const crew: [HeroId, 'idle' | 'shoot', number][] = [
    ['pendekar', 'idle', 40],
    ['kurir', 'shoot', 207],
    ['caping', 'idle', 122],
  ];
  for (const [hero, anim, headX] of crew) {
    const art = upscale(buildPlayerFrames(hero)[anim][0], 3);
    p.blit(art, headX - HEAD_COL * 3, GROUND_TOP + 4 - art.h);
  }

  // logo over the darkened top third
  const logo = buildLogo('TEMBAKMAN', 3);
  p.blit(logo, Math.floor((ART_W - logo.w) / 2), LOGO_Y);
  return p;
}

let cached: Pix | null = null;

/** The baked title frame. Built on first call, then reused. */
export function getTitleArt(): Pix {
  if (!cached) cached = buildTitleArt();
  return cached;
}
