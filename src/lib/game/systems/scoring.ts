import type { EntityType } from '../types.js';
import { ENEMIES, isEnemy } from '../enemies.js';

const HI_SCORE_KEY = 'tembakMan:hiScore';
/** Lives at the start of a run. */
export const START_LIVES = 3;
/** Points per remaining life when a stage is cleared. */
export const STAGE_CLEAR_BONUS_PER_LIFE = 1000;
/** Key used before the rename. Read once to migrate; never deleted. */
const LEGACY_HI_SCORE_KEY = 'metalSlugPwa:hiScore';

/** Parse a stored hi-score. Missing or non-integer text counts as no score. */
function parseHiScore(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw.trim())) return 0;
  return parseInt(raw, 10);
}

interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class Scoring {
  score = 0;
  lives: number;
  private storage: Storage;

  constructor(initialLives: number, storage?: Storage) {
    this.lives = initialLives;
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {} });
  }

  onEnemyKilled(type: EntityType): void {
    this.score += isEnemy(type) ? ENEMIES[type].points : 0;
  }

  onBossHit(): void {
    this.score += 50;
  }

  onBossKilled(): void {
    this.score += 5000;
  }

  onStageClear(): void {
    this.score += STAGE_CLEAR_BONUS_PER_LIFE * this.lives;
  }

  onPlayerHit(): { gameOver: boolean } {
    this.lives = Math.max(0, this.lives - 1);
    return { gameOver: this.lives === 0 };
  }

  loadHiScore(): number {
    try {
      const raw = this.storage.getItem(HI_SCORE_KEY);
      if (raw !== null) return parseHiScore(raw);
      const legacy = this.storage.getItem(LEGACY_HI_SCORE_KEY);
      const migrated = parseHiScore(legacy);
      if (legacy !== null && migrated > 0) this.migrate(migrated);
      return migrated;
    } catch {
      return 0;
    }
  }

  /** Copy a legacy score to the new key. Storage failures leave the score usable for this session. */
  private migrate(value: number): void {
    try {
      this.storage.setItem(HI_SCORE_KEY, String(value));
    } catch {
      // storage unavailable — fail silently
    }
  }

  saveHiScore(): void {
    try {
      const hi = this.loadHiScore();
      if (this.score > hi) {
        this.storage.setItem(HI_SCORE_KEY, String(this.score));
      }
    } catch {
      // storage unavailable — fail silently
    }
  }
}
