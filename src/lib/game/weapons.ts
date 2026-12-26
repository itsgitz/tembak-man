// Player weapons as data (pure: no svelte, no three). A new weapon is one more WEAPONS entry.

export type WeaponId = 'pistol' | 'machinegun';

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
