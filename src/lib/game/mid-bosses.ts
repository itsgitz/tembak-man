// Mid-bosses: a smaller boss that blocks each stage before the final boss.
// A stage may override the kind's hp (StageConfig MidBossSpawn.hp).
// Pure data: no three, no svelte.

export const MID_BOSS_KINDS = ['celeng', 'bajaj'] as const;
export type MidBossKind = (typeof MID_BOSS_KINDS)[number];

export type MidBossAttack = 'charge' | 'mortar' | 'burst';

export interface MidBossDef {
  /** HUD name. */
  name: string;
  hp: number;
  /** Attacks in the order they are used, then repeated. */
  attacks: readonly MidBossAttack[];
}

export const MID_BOSSES: Readonly<Record<MidBossKind, MidBossDef>> = {
  celeng: { name: 'CELENG', hp: 240, attacks: ['charge', 'mortar'] },
  bajaj: { name: 'BAJAJ', hp: 320, attacks: ['charge', 'burst'] },
};

/** Points for a mid-boss kill. */
export const MID_BOSS_POINTS = 2000;

/** Mid-boss hitbox width and height, in world units (all kinds use the same box). */
export const MID_BOSS_W = 2.6;
export const MID_BOSS_H = 2.0;
