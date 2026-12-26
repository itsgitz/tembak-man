// Shared score rules: pure TypeScript (no svelte, three, node or $env).
import { HERO_IDS, type HeroId } from '../game/heroes.js';
import { ENEMIES, isEnemy } from '../game/enemies.js';
import { KNIFE_POINTS_FACTOR } from '../game/systems/knife.js';
import { PRISONER_POINTS } from '../game/entities/prisoner.js';
import { MID_BOSS_POINTS } from '../game/mid-bosses.js';
import { BOSS_POINTS } from '../game/systems/collision.js';
import { STAGES } from '../game/stages/index.js';
import { START_LIVES, STAGE_CLEAR_BONUS_PER_LIFE } from '../game/systems/scoring.js';

export const NAME_MIN = 3;
export const NAME_MAX = 8;
export const TOP_COUNT = 20;

export type StageNumber = 1 | 2 | 3;

export interface ScoreEntry {
  rank: number;
  name: string;
  score: number;
  hero: HeroId;
  stage: StageNumber;
  won: boolean;
  date: string;
}

export interface SubmitBody {
  runKey: string;
  name: string;
  score: number;
  hero: HeroId;
  stage: StageNumber;
  won: boolean;
}

/** Trimmed upper-case 3 to 8 ASCII letters, or null. */
export function normalizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().toUpperCase();
  return /^[A-Z]{3,8}$/.test(name) ? name : null;
}

// Long unambiguous words match as a substring. Short words that occur inside ordinary names
// (for example DICKY or ASSYIFA) match only when they are the whole name.
const BLOCKED_LONG = [
  'faggot', 'nigger', 'nigga', 'bitch', 'whore', 'pussy', 'fuck', 'cunt', 'hitler',
  'kontol', 'memek', 'ngentot', 'jancok', 'jancuk', 'bajingan', 'bangsat', 'kampret',
  'anjing', 'goblok', 'pantek', 'pepek', 'jembut', 'peler', 'tolol',
];
const BLOCKED_WHOLE = [
  'ass', 'dick', 'cock', 'shit', 'nazi', 'slut', 'rape', 'sex', 'tit', 'tits',
  'babi', 'bego', 'coli', 'puki', 'entot',
];

/** True for a name on the short offensive list (English and Indonesian). */
export function isBlockedName(name: string): boolean {
  const n = name.trim().toUpperCase();
  if (BLOCKED_WHOLE.includes(n.toLowerCase())) return true;
  return BLOCKED_LONG.some((word) => n.includes(word.toUpperCase()));
}

/** Highest score a run that ended at this stage can earn. Derived from the game data. */
export function maxScoreFor(stage: StageNumber, won: boolean): number {
  let total = 0;
  for (let i = 0; i < STAGES.length; i++) {
    const s = STAGES[i];
    let stageMax = 0;
    for (const spawn of s.spawns) {
      if (!isEnemy(spawn.type)) continue;
      const info = ENEMIES[spawn.type];
      stageMax += spawn.count * info.points * (info.ground ? KNIFE_POINTS_FACTOR : 1);
    }
    for (const p of s.prisoners) {
      stageMax += PRISONER_POINTS;
      if (p.reward.kind === 'points') stageMax += p.reward.points;
    }
    stageMax += MID_BOSS_POINTS + BOSS_POINTS;
    const stageNumber = s.id as StageNumber;
    const clear = stageNumber < stage || (stageNumber === stage && won);
    if (clear) stageMax += STAGE_CLEAR_BONUS_PER_LIFE * START_LIVES;
    if (stageNumber <= stage) total += stageMax;
  }
  return total;
}

/** Lowest score of a run that reached this stage: each cleared stage needs its mid-boss, its boss and one life. */
export function minScoreFor(stage: StageNumber, won: boolean): number {
  const cleared = won ? stage : stage - 1;
  return cleared * (MID_BOSS_POINTS + BOSS_POINTS + STAGE_CLEAR_BONUS_PER_LIFE);
}

export const LAST_STAGE: StageNumber = 3;

export function isPossibleScore(score: number, stage: StageNumber, won: boolean): boolean {
  if (!Number.isInteger(score) || score <= 0) return false;
  if (score % 50 !== 0) return false;
  if (won && stage !== LAST_STAGE) return false;
  return score >= minScoreFor(stage, won) && score <= maxScoreFor(stage, won);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParseResult =
  | { ok: true; value: SubmitBody }
  | { ok: false; error: 'bad-request' | 'bad-name' | 'bad-score' };

/** Validates a POST body. Unknown keys are ignored and odd input never throws. */
export function parseSubmit(body: unknown): ParseResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, error: 'bad-request' };
  }
  const b = body as Record<string, unknown>;
  if (typeof b.runKey !== 'string' || !UUID_RE.test(b.runKey)) return { ok: false, error: 'bad-request' };
  const name = normalizeName(b.name);
  if (name === null) return { ok: false, error: 'bad-name' };
  if (b.stage !== 1 && b.stage !== 2 && b.stage !== 3) return { ok: false, error: 'bad-request' };
  const stage = b.stage;
  if (typeof b.won !== 'boolean') return { ok: false, error: 'bad-request' };
  const won = b.won;
  if (typeof b.hero !== 'string' || !(HERO_IDS as readonly string[]).includes(b.hero)) {
    return { ok: false, error: 'bad-request' };
  }
  const score = b.score;
  if (typeof score !== 'number' || !Number.isFinite(score) || !Number.isInteger(score)) {
    return { ok: false, error: 'bad-score' };
  }
  if (!isPossibleScore(score, stage, won)) return { ok: false, error: 'bad-score' };
  return {
    ok: true,
    value: { runKey: b.runKey, name, score, hero: b.hero as HeroId, stage, won },
  };
}
