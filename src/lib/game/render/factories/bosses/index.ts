import type { TankBossKind } from '../../../bosses.js';
import { KOMODO } from './komodo.js';
import { KUMBANG } from './kumbang.js';
import type { BossSkin } from './skin.js';
import { TRUK } from './truk.js';

/** One skin per boss kind. */
export const BOSS_SKINS: Record<TankBossKind, BossSkin> = {
  komodo: KOMODO,
  truk: TRUK,
  kumbang: KUMBANG,
};
