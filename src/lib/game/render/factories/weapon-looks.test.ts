import { test, expect, describe } from 'bun:test';
import { WEAPON_IDS, type WeaponId } from '../../weapons.js';
import { BULLET_LOOK } from './fx-mesh.js';
import { FLASH_LOOK } from './player-frames.js';
import { buildCrateFrames, CRATE_WEAPONS } from './crate-frames.js';
import { weaponIcon } from '../../../ui/icons.js';
import type { Pix } from '../pixel/pix.js';

const key = (p: Pix) => `${p.w}x${p.h}:${Array.from(p.data).join(',')}`;
const unique = (ps: Pix[]) => new Set(ps.map(key)).size;

describe('every weapon has its own look', () => {
  test('a bullet look with a pool count for every weapon, and the bullets differ', () => {
    for (const id of WEAPON_IDS) expect(BULLET_LOOK[id as WeaponId], id).toBeDefined();
    const first = WEAPON_IDS.map((id) => Object.values(BULLET_LOOK[id].build())[0][0]);
    expect(unique(first)).toBe(WEAPON_IDS.length);
  });

  test('a muzzle flash for every weapon; the shotgun and rocket flashes differ from the pistol and each other', () => {
    const ids: WeaponId[] = ['pistol', 'shotgun', 'rocket'];
    const horiz: Pix[] = [];
    const up: Pix[] = [];
    for (const id of WEAPON_IDS) expect(FLASH_LOOK[id], id).toBeDefined();
    for (const id of ids) {
      horiz.push(Object.values(FLASH_LOOK[id].horizontal())[0][0]);
      up.push(Object.values(FLASH_LOOK[id].up())[0][0]);
    }
    expect(unique(horiz)).toBe(ids.length);
    expect(unique(up)).toBe(ids.length);
  });

  test('a crate look for every weapon, same size, and the crates differ', () => {
    const crates = CRATE_WEAPONS.map((id) => buildCrateFrames(id).idle[0]);
    expect(unique(crates)).toBe(CRATE_WEAPONS.length);
    for (const c of crates) expect([c.w, c.h]).toEqual([26, 22]);
  });

  test('an icon for every weapon, at most 18 x 9 px, and the icons differ', () => {
    const icons = WEAPON_IDS.map((id) => weaponIcon(id));
    expect(unique(icons)).toBe(WEAPON_IDS.length);
    for (const p of icons) {
      expect(p.w).toBeLessThanOrEqual(18);
      expect(p.h).toBeLessThanOrEqual(9);
    }
  });
});
