// Player weapons as data (pure: no svelte, no three). A new weapon is one more WEAPONS entry.

export type WeaponId = 'pistol' | 'machinegun' | 'shotgun' | 'rocket';

/** Area damage of a bullet that explodes on contact. */
export interface BlastDef {
  /** Radius from the contact point, in world units, measured to the nearest point of each target's hitbox. */
  radius: number;
  /** Damage to a boss in the blast. Enemies die in any blast. */
  damage: number;
}

/** The weapon a player holds at the start of a life and after losing one. */
export const DEFAULT_WEAPON: WeaponId = 'pistol';

export interface WeaponDef {
  id: WeaponId;
  /** Short name shown in the HUD and aria labels. */
  name: string;
  /** Minimum time between trigger pulls, in ms. */
  cooldownMs: number;
  /** Damage to a boss per bullet. Enemies die in one hit whatever the damage. */
  damage: number;
  /** Bullet speed, world units per second. */
  speed: number;
  /** Rounds given by a crate. Infinity for the pistol. */
  startAmmo: number;
  /** Most rounds the player can hold. Infinity for the pistol. */
  maxAmmo: number;
  /** One bullet per entry, at this many degrees off the aim direction. One round is used per trigger pull. */
  angles: readonly number[];
  /** How long the muzzle flash shows, in ms. */
  flashMs: number;
  /** Whether each shot puffs muzzle smoke. */
  smoke: boolean;
  /** Units a bullet travels before it disappears. Undefined means no limit (the bullet ends on a hit or when culled). */
  range?: number;
  /** Explodes on contact with an enemy, hitting everything near it. Undefined means a plain bullet. */
  blast?: BlastDef;
  /** Hitbox size in world units, along the flight direction (w) and across it (h). Undefined keeps the default size. */
  bulletSize?: { w: number; h: number };
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    name: 'GUN',
    cooldownMs: 200,
    damage: 10,
    speed: 20,
    startAmmo: Infinity,
    maxAmmo: Infinity,
    angles: [0],
    flashMs: 80,
    smoke: true,
  },
  machinegun: {
    id: 'machinegun',
    name: 'MACHINE GUN',
    cooldownMs: 80,
    damage: 6,
    speed: 26,
    startAmmo: 100,
    maxAmmo: 200,
    angles: [0],
    flashMs: 56, // kick, recover, settle: one tick each, then a gap before the next shot
    smoke: false,
  },
  shotgun: {
    id: 'shotgun',
    name: 'SHOTGUN',
    cooldownMs: 560,
    damage: 8,
    speed: 24,
    startAmmo: 20,
    maxAmmo: 40,
    angles: [-12, -6, 0, 6, 12], // five pellets per shell: wide at close range, thin at long range
    flashMs: 96,
    smoke: true,
    range: 9,
  },
  rocket: {
    id: 'rocket',
    name: 'ROCKET',
    cooldownMs: 800,
    damage: 0, // no direct damage: all of it is the blast
    speed: 15,
    startAmmo: 10,
    maxAmmo: 20,
    angles: [0],
    flashMs: 96,
    smoke: true,
    blast: { radius: 3, damage: 60 },
    bulletSize: { w: 0.9, h: 0.35 },
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

/** What a player holds: the weapon and its rounds (Infinity for the pistol). */
export interface WeaponHolder {
  weapon: WeaponId;
  ammo: number;
}

/**
 * Crate pickup. The same weapon adds its start ammo up to its maximum.
 * A different weapon replaces the held one with its start ammo.
 */
export function giveWeapon(holder: WeaponHolder, id: WeaponId): void {
  const def = WEAPONS[id];
  if (holder.weapon === id) {
    holder.ammo = Math.min(def.maxAmmo, holder.ammo + def.startAmmo);
    return;
  }
  holder.weapon = id;
  holder.ammo = def.startAmmo;
}

/** Low ammo: 20 % of the start ammo or less. The pistol (unlimited) is never low. */
export function isLowAmmo(id: WeaponId, ammo: number): boolean {
  const start = WEAPONS[id].startAmmo;
  return Number.isFinite(start) && ammo <= start * 0.2;
}

/** One round per shot. The last round returns the pistol. */
export function spendAmmo(holder: WeaponHolder): void {
  if (holder.weapon === DEFAULT_WEAPON) return;
  holder.ammo -= 1;
  if (holder.ammo <= 0) resetWeapon(holder);
}

/** Back to the pistol with unlimited ammo. */
export function resetWeapon(holder: WeaponHolder): void {
  holder.weapon = DEFAULT_WEAPON;
  holder.ammo = WEAPONS[DEFAULT_WEAPON].startAmmo;
}
