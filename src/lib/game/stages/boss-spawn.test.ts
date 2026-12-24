import { test, expect, describe } from 'bun:test';
import { stage1 } from './stage-1.js';
import { stage2 } from './stage-2.js';

// Ground segments top at y = 1 (renderer GROUND_TOP_Y). The boss origin must sit on that top.
const GROUND_TOP_Y = 1;

describe('boss spawn height', () => {
  for (const stage of [stage1, stage2]) {
    test(`stage ${stage.id}: boss stands on ground top`, () => {
      expect(stage.bossTrigger.bossSpawnY).toBe(GROUND_TOP_Y);
    });

    test(`stage ${stage.id}: boss hitbox (h=3) overlaps a standing player's bullet and body`, () => {
      const bossBottom = stage.bossTrigger.bossSpawnY;
      const bossTop = bossBottom + 3;
      const playerBulletY = GROUND_TOP_Y + 0.8; // player shoot() spawn y
      const playerTop = GROUND_TOP_Y + 2;
      expect(playerBulletY).toBeGreaterThanOrEqual(bossBottom);
      expect(playerBulletY).toBeLessThanOrEqual(bossTop);
      // boss shots leave hitbox centre; they must reach the player body band
      const bossShotY = bossBottom + 1.5;
      expect(bossShotY).toBeLessThanOrEqual(playerTop);
      expect(bossShotY).toBeGreaterThanOrEqual(GROUND_TOP_Y);
    });
  }
});
