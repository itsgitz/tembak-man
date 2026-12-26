import type { Screen } from './types.js';
import type { WeaponId } from './weapons.js';
import { DEFAULT_WEAPON, WEAPONS } from './weapons.js';

export interface GameState {
  screen: Screen;
  score: number;
  hiScore: number;
  lives: number;
  stageIndex: number;
  bossHp: number;
  bossHpMax: number;
  /** Name of the boss on screen (BOSS_NAMES), empty when none. */
  bossName: string;
  grenades: number;
  /** Weapon in hand (HUD). */
  weapon: WeaponId;
  /** Rounds left (HUD). Infinity for the pistol. */
  ammo: number;
  /** Prisoners freed in the stage (HUD, stage clear). */
  prisonersFreed: number;
  /** Prisoners in the stage. */
  prisonersTotal: number;
  /** True while the run is paused. The screen stays 'playing' so the scene and music are not reset. */
  paused: boolean;
  /** Driven tank status (HUD), or null on foot. */
  vehicle: { hp: number; hpMax: number; shells: number } | null;
}

export const gameState = $state<GameState>({
  screen: 'menu',
  score: 0,
  hiScore: 0,
  lives: 3,
  stageIndex: 0,
  bossHp: 0,
  bossHpMax: 0,
  bossName: '',
  grenades: 10,
  weapon: DEFAULT_WEAPON,
  ammo: WEAPONS[DEFAULT_WEAPON].startAmmo,
  prisonersFreed: 0,
  prisonersTotal: 0,
  paused: false,
  vehicle: null,
});

export function setPaused(p: boolean): void {
  if (gameState.paused !== p) gameState.paused = p;
}

export function setScreen(s: Screen): void {
  if (gameState.screen !== s) gameState.screen = s;
}

export function addScore(points: number): void {
  const next = gameState.score + points;
  if (next !== gameState.score) gameState.score = next;
  if (gameState.score > gameState.hiScore) gameState.hiScore = gameState.score;
}

export function setLives(n: number): void {
  if (gameState.lives !== n) gameState.lives = n;
}

export function setGrenades(n: number): void {
  if (gameState.grenades !== n) gameState.grenades = n;
}

export function setWeapon(weapon: WeaponId, ammo: number): void {
  if (gameState.weapon !== weapon) gameState.weapon = weapon;
  if (gameState.ammo !== ammo) gameState.ammo = ammo;
}

export function setPrisonersFreed(n: number): void {
  if (gameState.prisonersFreed !== n) gameState.prisonersFreed = n;
}

export function setPrisonersTotal(n: number): void {
  if (gameState.prisonersTotal !== n) gameState.prisonersTotal = n;
}

export function setBossHp(hp: number, max?: number): void {
  if (gameState.bossHp !== hp) gameState.bossHp = hp;
  if (max !== undefined && gameState.bossHpMax !== max) gameState.bossHpMax = max;
}

export function setBossName(name: string): void {
  if (gameState.bossName !== name) gameState.bossName = name;
}

export function setVehicle(v: { hp: number; hpMax: number; shells: number } | null): void {
  const cur = gameState.vehicle;
  if (v === null) {
    if (cur !== null) gameState.vehicle = null;
    return;
  }
  if (!cur || cur.hp !== v.hp || cur.hpMax !== v.hpMax || cur.shells !== v.shells) gameState.vehicle = v;
}

export function advanceStage(): void {
  gameState.stageIndex = gameState.stageIndex + 1;
}

export function resetForStage(stageIndex: number): void {
  gameState.stageIndex = stageIndex;
  gameState.bossHp = 0;
  gameState.bossHpMax = 0;
  gameState.bossName = '';
  gameState.prisonersFreed = 0;
  gameState.prisonersTotal = 0;
  gameState.vehicle = null;
}
