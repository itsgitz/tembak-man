import { test, expect, describe } from 'bun:test';
import { WEAPONS, DEFAULT_WEAPON, giveWeapon, spendAmmo, resetWeapon, type WeaponHolder } from './weapons.js';

const holder = (weapon: WeaponHolder['weapon'], ammo: number): WeaponHolder => ({ weapon, ammo });

describe('weapon data', () => {
  test('the default weapon is the pistol, named GUN, with unlimited ammo', () => {
    expect(DEFAULT_WEAPON).toBe('pistol');
    expect(WEAPONS.pistol.name).toBe('GUN');
    expect(WEAPONS.pistol.maxAmmo).toBe(Infinity);
  });

  test('pistol keeps today numbers: 200 ms, damage 10, speed 20, one straight shot, smoke', () => {
    const p = WEAPONS.pistol;
    expect([p.cooldownMs, p.damage, p.speed, p.flashMs]).toEqual([200, 10, 20, 80]);
    expect([...p.angles]).toEqual([0]);
    expect(p.smoke).toBe(true);
  });

  test('machine gun: 80 ms, damage 6, speed 26, 100 start, 200 max, no smoke', () => {
    const m = WEAPONS.machinegun;
    expect(m.name).toBe('MACHINE GUN');
    expect([m.cooldownMs, m.damage, m.speed, m.startAmmo, m.maxAmmo, m.flashMs]).toEqual([80, 6, 26, 100, 200, 56]);
    expect([...m.angles]).toEqual([0]);
    expect(m.smoke).toBe(false);
  });
});

describe('giveWeapon()', () => {
  test('a different weapon replaces the held one with its start ammo', () => {
    const h = holder('pistol', Infinity);
    giveWeapon(h, 'machinegun');
    expect(h).toEqual({ weapon: 'machinegun', ammo: 100 });
  });

  test('the same weapon adds start ammo up to the limit', () => {
    const h = holder('machinegun', 30);
    giveWeapon(h, 'machinegun');
    expect(h.ammo).toBe(130);
    giveWeapon(h, 'machinegun');
    giveWeapon(h, 'machinegun');
    expect(h.ammo).toBe(200);
  });

  test('a different weapon replaces even when the held one has ammo left', () => {
    const h = holder('machinegun', 150);
    giveWeapon(h, 'pistol');
    expect(h).toEqual({ weapon: 'pistol', ammo: Infinity });
  });
});

describe('spendAmmo()', () => {
  test('one round per shot', () => {
    const h = holder('machinegun', 100);
    spendAmmo(h);
    expect(h).toEqual({ weapon: 'machinegun', ammo: 99 });
  });

  test('the last round returns the pistol', () => {
    const h = holder('machinegun', 1);
    spendAmmo(h);
    expect(h).toEqual({ weapon: 'pistol', ammo: Infinity });
  });

  test('the pistol never spends ammo', () => {
    const h = holder('pistol', Infinity);
    spendAmmo(h);
    expect(h).toEqual({ weapon: 'pistol', ammo: Infinity });
  });
});

describe('resetWeapon()', () => {
  test('returns to the pistol with unlimited ammo', () => {
    const h = holder('machinegun', 42);
    resetWeapon(h);
    expect(h).toEqual({ weapon: 'pistol', ammo: Infinity });
  });
});

import { isLowAmmo, WEAPON_IDS } from './weapons.js';

describe('shotgun and rocket data', () => {
  test('shotgun: 560 ms, 8 damage, 5 pellets over 24 degrees, 9-unit range, start 20, max 40', () => {
    const s = WEAPONS.shotgun;
    expect(s.name).toBe('SHOTGUN');
    expect([s.cooldownMs, s.damage, s.speed, s.startAmmo, s.maxAmmo]).toEqual([560, 8, 24, 20, 40]);
    expect(s.angles).toEqual([-12, -6, 0, 6, 12]);
    expect(s.range).toBe(9);
    expect(s.smoke).toBe(true);
  });

  test('rocket: 800 ms, no direct damage, blast 3 units and 60 damage, start 10, max 20, no range limit', () => {
    const r = WEAPONS.rocket;
    expect(r.name).toBe('ROCKET');
    expect([r.cooldownMs, r.damage, r.speed, r.startAmmo, r.maxAmmo]).toEqual([800, 0, 15, 10, 20]);
    expect(r.angles).toEqual([0]);
    expect(r.blast).toEqual({ radius: 3, damage: 60 });
    expect(r.range).toBeUndefined();
    expect(r.bulletSize).toEqual({ w: 0.9, h: 0.35 });
  });

  test('the old weapons have no range, blast or bullet size', () => {
    for (const id of ['pistol', 'machinegun'] as const) {
      expect(WEAPONS[id].range).toBeUndefined();
      expect(WEAPONS[id].blast).toBeUndefined();
      expect(WEAPONS[id].bulletSize).toBeUndefined();
    }
  });

  test('a crate of either new weapon replaces the held one with its start ammo', () => {
    const h = holder('machinegun', 50);
    giveWeapon(h, 'shotgun');
    expect(h).toEqual({ weapon: 'shotgun', ammo: 20 });
    giveWeapon(h, 'rocket');
    expect(h).toEqual({ weapon: 'rocket', ammo: 10 });
  });

  test('every weapon id is a key of WEAPONS', () => {
    expect(WEAPON_IDS.sort()).toEqual(['machinegun', 'pistol', 'rocket', 'shotgun']);
  });
});

describe('isLowAmmo()', () => {
  test('low means 20 % of the start ammo or less', () => {
    expect(isLowAmmo('machinegun', 20)).toBe(true);
    expect(isLowAmmo('machinegun', 21)).toBe(false);
    expect(isLowAmmo('shotgun', 4)).toBe(true);
    expect(isLowAmmo('shotgun', 5)).toBe(false);
    expect(isLowAmmo('rocket', 2)).toBe(true);
    expect(isLowAmmo('rocket', 3)).toBe(false);
  });

  test('the pistol is never low', () => {
    expect(isLowAmmo('pistol', Infinity)).toBe(false);
    expect(isLowAmmo('pistol', 0)).toBe(false);
  });
});
