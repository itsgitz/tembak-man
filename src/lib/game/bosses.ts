// Boss kinds. Pure data: no three, no svelte.

/** Bosses drawn as tanks (ground bosses). */
export const TANK_BOSS_KINDS = ['komodo', 'truk', 'kumbang'] as const;
export type TankBossKind = (typeof TANK_BOSS_KINDS)[number];

/** Bosses that fly over the arena. */
export const FLYING_BOSS_KINDS = ['capung'] as const;
export type FlyingBossKind = (typeof FLYING_BOSS_KINDS)[number];

export const BOSS_KINDS = [...TANK_BOSS_KINDS, ...FLYING_BOSS_KINDS] as const;
export type BossKind = TankBossKind | FlyingBossKind;

export const DEFAULT_BOSS: TankBossKind = 'truk';

export const BOSS_NAMES: Record<BossKind, string> = {
  komodo: 'KOMODO',
  truk: 'TRUK',
  kumbang: 'KUMBANG',
  capung: 'CAPUNG',
};

/** True for a boss that flies (capung). */
export function isFlyingBoss(kind: BossKind): kind is FlyingBossKind {
  return (FLYING_BOSS_KINDS as readonly string[]).includes(kind);
}

/** Picks one boss from a stage's list. `random` returns [0, 1); injected so tests can fix the pick. */
export function pickBossKind(kinds: readonly BossKind[], random: () => number = Math.random): BossKind {
  const i = Math.min(kinds.length - 1, Math.floor(random() * kinds.length));
  return kinds[i];
}
