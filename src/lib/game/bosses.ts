// Stage bosses. Pure data: no three, no svelte.

export const BOSS_KINDS = ['komodo', 'truk', 'kumbang'] as const;
export type BossKind = (typeof BOSS_KINDS)[number];

export const DEFAULT_BOSS: BossKind = 'truk';

export const BOSS_NAMES: Record<BossKind, string> = {
  komodo: 'KOMODO',
  truk: 'TRUK',
  kumbang: 'KUMBANG',
};

/** Picks one boss from a stage's list. `random` returns [0, 1); injected so tests can fix the pick. */
export function pickBossKind(kinds: readonly BossKind[], random: () => number = Math.random): BossKind {
  const i = Math.min(kinds.length - 1, Math.floor(random() * kinds.length));
  return kinds[i];
}
