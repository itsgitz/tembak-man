import { test, expect } from 'bun:test';
import { processCollisions } from './collision.js';
import type { Entity, World } from '../types.js';

function ent(type: Entity['type'], x: number, y: number, w: number, h: number, alive = true): Entity {
  return { id: Math.random(), type, x, y, vx: 0, vy: 0, w, h, alive, mesh: null, update() {} } as Entity;
}

function ctxWith(onStageClear: () => void) {
  return {
    score: 0,
    lives: 3,
    onScoreChange() {},
    onLivesChange() {},
    onGameOver() {},
    onStageClear,
  };
}

test('the end gate does not clear the stage while the boss is alive', () => {
  const player = ent('player', 194, 1, 1, 2);
  const gate = ent('end-gate', 194.5, 0, 2, 4);
  const boss = ent('boss', 180, 1, 4, 4);
  const world: World = {
    entities: [player, gate, boss],
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn() {}, kill(e) { e.alive = false; }, emit() {}, camera: { x: 0 },
  };
  let cleared = 0;
  processCollisions(world, ctxWith(() => { cleared++; }));
  expect(cleared).toBe(0);
  // once the boss is dead, touching the gate clears the stage
  boss.alive = false;
  processCollisions(world, ctxWith(() => { cleared++; }));
  expect(cleared).toBe(1);
});
