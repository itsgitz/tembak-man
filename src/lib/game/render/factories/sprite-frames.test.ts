import { test, expect, describe } from 'bun:test';
import type { Pix } from '../pixel/pix.js';
import {
  buildPlayerLegsFrames, buildPlayerTorsoFrames, buildPlayerFlashFrames, buildPlayerFlashUpFrames, buildPlayerFrames, buildPlayerHeroFrames,
} from './player-frames.js';
import { HERO_IDS } from '../../heroes.js';
import { TANK_BOSS_KINDS } from '../../bosses.js';
import { buildSoldierFrames } from './soldier-frames.js';
import {
  buildTurretBagsFrames, buildTurretDomeFrames, buildTurretGlowFrames, buildTurretBarrelFrames,
  buildTurretFlashFrames, buildTurretCompositeFrames,
} from './turret-frames.js';
import {
  buildDroneHullFrames, buildDroneRotorFrames, buildDroneLightFrames, buildDroneNavFrames, buildDroneCompositeFrames,
} from './drone-frames.js';
import { buildBossFrames, buildBossCompositeFrames, buildBossDeathFrames, buildBossMuzzleFrames } from './boss-frames.js';
import { buildCapungFrames, buildCapungCompositeFrames } from './capung-frames.js';
import {
  buildExplosionBig, buildExplosionSmall, buildExplosionCyan, buildDebris, buildSpark, buildSparkCyan,
  buildPuff, buildPlayerTracer, buildEnemyOrb,
} from './fx-frames.js';

/**
 * Frames that are blank by design: a nav light in its off blink, and the boss after it has gone.
 * Keyed by builder name, then anim name, then frame indexes.
 */
const BLANK_BY_DESIGN: Record<string, Record<string, number[]>> = {
  'drone nav': { blink: [1] },
};
/** Boss death frames 6 (blink off) and 7 (boss gone) are blank for every kind. */
for (const kind of TANK_BOSS_KINDS) BLANK_BY_DESIGN[`boss death ${kind}`] = { death: [6, 7] };

/** Every sprite frame builder in the render layer. Each boss layer is its own sheet (own size). */
const BUILDERS: Array<[string, () => Record<string, Pix[]>]> = [
  ['player flash', buildPlayerFlashFrames],
  ['player flash up', buildPlayerFlashUpFrames],
  ['soldier', buildSoldierFrames],
  ['turret bags', buildTurretBagsFrames],
  ['turret dome', buildTurretDomeFrames],
  ['turret glow', buildTurretGlowFrames],
  ['turret barrel', buildTurretBarrelFrames],
  ['turret flash', buildTurretFlashFrames],
  ['turret composite', buildTurretCompositeFrames],
  ['drone hull', buildDroneHullFrames],
  ['drone rotor', buildDroneRotorFrames],
  ['drone light', buildDroneLightFrames],
  ['drone nav', buildDroneNavFrames],
  ['drone composite', buildDroneCompositeFrames],
  ['boss muzzle', buildBossMuzzleFrames],
  ['capung body', buildCapungFrames],
  ['capung composite', buildCapungCompositeFrames],
  ['fx explosion big', buildExplosionBig],
  ['fx explosion small', buildExplosionSmall],
  ['fx explosion cyan', buildExplosionCyan],
  ['fx debris', buildDebris],
  ['fx spark', buildSpark],
  ['fx spark cyan', buildSparkCyan],
  ['fx puff', buildPuff],
  ['fx player tracer', buildPlayerTracer],
  ['fx enemy orb', buildEnemyOrb],
];

// Every hero and every boss kind goes through the same checks.
for (const hero of HERO_IDS) {
  BUILDERS.push(
    [`player legs ${hero}`, () => buildPlayerLegsFrames(hero)],
    [`player torso ${hero}`, () => buildPlayerTorsoFrames(hero)],
    [`player ${hero}`, () => buildPlayerFrames(hero)],
    [`player hero ${hero}`, () => buildPlayerHeroFrames(hero)],
  );
}
for (const kind of TANK_BOSS_KINDS) {
  BUILDERS.push(
    [`boss composite ${kind}`, () => buildBossCompositeFrames(kind)],
    [`boss death ${kind}`, () => buildBossDeathFrames(kind)],
    [`boss hull ${kind}`, () => buildBossFrames(kind).hull],
    [`boss tracks ${kind}`, () => buildBossFrames(kind).tracks],
    [`boss turret ${kind}`, () => buildBossFrames(kind).turret],
    [`boss cannon ${kind}`, () => buildBossFrames(kind).cannon],
    [`boss eyes ${kind}`, () => buildBossFrames(kind).eyes],
    [`boss fx ${kind}`, () => buildBossFrames(kind).fx],
  );
}

function opaqueCount(p: Pix): number {
  let n = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 0) n++;
  return n;
}

describe('sprite frame builders', () => {
  for (const [name, build] of BUILDERS) {
    test(`${name}: frames share one size and are non-empty`, () => {
      const sheet = build();
      const anims = Object.keys(sheet);
      expect(anims.length).toBeGreaterThan(0);
      const first = sheet[anims[0]][0];
      const blank = BLANK_BY_DESIGN[name] ?? {};
      for (const anim of anims) {
        expect(sheet[anim].length).toBeGreaterThan(0);
        sheet[anim].forEach((f, i) => {
          expect(f.w).toBe(first.w);
          expect(f.h).toBe(first.h);
          if (blank[anim]?.includes(i)) expect(opaqueCount(f)).toBe(0);
          else expect(opaqueCount(f)).toBeGreaterThan(0);
        });
      }
    });

    test(`${name}: two builds are identical`, () => {
      const a = build();
      const b = build();
      expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
      for (const anim of Object.keys(a)) {
        expect(b[anim].length).toBe(a[anim].length);
        for (let i = 0; i < a[anim].length; i++) {
          expect(b[anim][i].w).toBe(a[anim][i].w);
          expect(b[anim][i].h).toBe(a[anim][i].h);
          expect(Buffer.from(b[anim][i].data).equals(Buffer.from(a[anim][i].data))).toBe(true);
        }
      }
    });
  }
});
