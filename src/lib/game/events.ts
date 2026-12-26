import type { WeaponId } from './weapons.js';
import type { Reward } from './rewards.js';

export type ExplosionKind = 'soldier' | 'turret' | 'drone' | 'boss' | 'grenade' | 'rocket';

export type GameEvent =
  | { type: 'shoot'; x: number; y: number; weapon?: WeaponId }
  | { type: 'pickup'; x: number; y: number; weapon?: WeaponId; reward?: Reward['kind'] }
  | { type: 'prisoner-freed'; x: number; y: number }
  | { type: 'grenade-throw'; x: number; y: number }
  | { type: 'enemy-throw'; x: number; y: number }
  | { type: 'explosion'; x: number; y: number; kind?: ExplosionKind }
  | { type: 'jump' }
  | { type: 'knife'; x: number; y: number }
  | { type: 'shield-hit'; x: number; y: number }
  | { type: 'player-hit' }
  | { type: 'vehicle-enter' }
  | { type: 'vehicle-exit' }
  | { type: 'vehicle-hit' }
  | { type: 'vehicle-destroyed' }
  | { type: 'enemy-death'; x: number; y: number; kind?: ExplosionKind }
  | { type: 'boss-phase'; phase: number }
  | { type: 'mid-boss-start' }
  | { type: 'mid-boss-defeat' }
  | { type: 'stage-clear' }
  | { type: 'game-over' };

export type GameEventListener = (event: GameEvent) => void;

export interface EventBus {
  emit(event: GameEvent): void;
  subscribe(listener: GameEventListener): () => void;
}

export function createEventBus(): EventBus {
  const listeners = new Set<GameEventListener>();

  return {
    emit(event) {
      for (const fn of listeners) fn(event);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
