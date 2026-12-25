// Playable heroes. Pure data: no three, no svelte.

export const HERO_IDS = ['caping', 'kurir', 'pendekar'] as const;
export type HeroId = (typeof HERO_IDS)[number];

export const DEFAULT_HERO: HeroId = 'caping';

export const HERO_NAMES: Record<HeroId, string> = {
  caping: 'CAPING',
  kurir: 'KURIR',
  pendekar: 'PENDEKAR',
};

/** Returns a known hero id, or DEFAULT_HERO for anything else (stored value, typo, null). */
export function parseHeroId(v: unknown): HeroId {
  return typeof v === 'string' && (HERO_IDS as readonly string[]).includes(v) ? (v as HeroId) : DEFAULT_HERO;
}

export const HERO_STORAGE_KEY = 'tembakMan:hero';

/** Minimal storage shape, so tests can pass a fake. */
export interface HeroStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Last used hero. A missing, throwing or unknown store reads as DEFAULT_HERO. */
export function readStoredHero(storage: HeroStorage | undefined): HeroId {
  try {
    return parseHeroId(storage?.getItem(HERO_STORAGE_KEY));
  } catch {
    return DEFAULT_HERO;
  }
}

/** Remember the chosen hero. A failing store is ignored: the game still runs. */
export function writeStoredHero(storage: HeroStorage | undefined, hero: HeroId): void {
  try {
    storage?.setItem(HERO_STORAGE_KEY, hero);
  } catch {
    /* private mode or full quota: the choice lasts for this page only */
  }
}
