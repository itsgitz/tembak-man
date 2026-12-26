// What a freed prisoner gives (pure: no svelte, no three). Stage data sets each prisoner's reward.
import type { WeaponId } from './weapons.js';

export type Reward =
  | { kind: 'weapon'; weapon: WeaponId }
  | { kind: 'grenades'; count: number }
  | { kind: 'points'; points: number };

/** Most grenades a hero can carry. The start value (MAX_GRENADES) is lower. */
export const GRENADE_CAP = 20;
