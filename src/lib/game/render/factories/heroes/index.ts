import type { HeroId } from '../../../heroes.js';
import { CAPING } from './caping.js';
import { KURIR } from './kurir.js';
import { PENDEKAR } from './pendekar.js';
import type { HeroSkin } from './skin.js';

/** One skin per hero id. */
export const HERO_SKINS: Record<HeroId, HeroSkin> = {
  caping: CAPING,
  kurir: KURIR,
  pendekar: PENDEKAR,
};
