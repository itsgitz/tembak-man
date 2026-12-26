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
