import { test, expect, describe } from 'bun:test';
import type { Entity, World } from '../types.js';
import type { GameEvent } from '../events.js';
import {
  createFlyingBoss,
  FLYING_BOSS_W, FLYING_BOSS_H, FLYING_HOVER_Y, FLYING_BOB_AMPLITUDE,
  FLYING_APPROACH_MIN_MS, FLYING_APPROACH_MAX_MS, FLYING_WINDUP_MS, FLYING_RECOVER_MS,
  AIM_SHOT_COUNT, AIM_SHOT_INTERVAL_MS, AIM_BULLET_SPEED,
  BOMB_COUNT, BOMB_SPACING, BOMB_FLY_SPEED, BOMB_LAND_Y,
  RAIN_WAVES, RAIN_WAVE_DELAY_MS, RAIN_Y, RAIN_SPEED, RAIN_COLUMN_STEP, RAIN_HALF_WIDTH,
  RAIN_GAP, RAIN_GAP_OFFSET, RAIN_BULLET_W,
  type FlyingBossEntity, type FlyingBossAttack,
} from './flying-boss.js';
import { bossPhaseFor } from '../systems/boss-ai.js';
import { createPlayer, PIT_DEATH_Y } from './player.js';
import { createBullet } from './bullet.js';
import { createEnemyGrenade } from './enemy-grenade.js';
import { createGround } from './terrain.js';
import { createActionMap } from '../systems/input.js';
import { processCollisions, type CollisionContext } from '../systems/collision.js';
import { ARENA_WALL_MARGIN, createArena, bossSpawnInArena, clampCameraCentre } from '../systems/arena.js';
import { stage3 } from '../stages/stage-3.js';
import { ENEMY_GRENADE_W } from './enemy-grenade.js';

const DT = 16;

interface Harness {
  world: World;
  entities: Entity[];
  boss: FlyingBossEntity;
  hero: Entity & { x: number; y: number; vx: number; vy: number; w: number; h: number; invincible?: boolean; invincibleTimer?: number; onGround?: boolean };
  actions: ReturnType<typeof createActionMap>;
  events: GameEvent[];
  spawned: Array<{ ms: number; t: Partial<Entity> & { type: Entity['type'] } }>;
  ctx: CollisionContext;
  lives: number;
  hits: number;
  ms: number;
  step(dt?: number): void;
}

function harness(opts: {
  bossX?: number; bossHp?: number; heroX?: number; arena?: { left: number; right: number } | null;
  cameraX?: number; halfView?: number; ground?: boolean;
} = {}): Harness {
  const arena = opts.arena === undefined ? { left: 0, right: 90 } : opts.arena;
  const heroX = opts.heroX ?? 40;
  const cameraX = opts.cameraX ?? 40;
  const halfView = opts.halfView ?? 30;
  const actions = createActionMap();
  const events: GameEvent[] = [];
  const spawned: Harness['spawned'] = [];
  const boss = createFlyingBoss(opts.bossX ?? 2.5, FLYING_HOVER_Y, opts.bossHp ?? 600);
  const hero = createPlayer(heroX, 1);
  hero.onGround = true;
  const entities: Entity[] = [boss, hero];
  if (opts.ground !== false) entities.push(createGround({ x: -10, width: 120, y: 0, height: 1 }));
  let ms = 0;
  const h: Harness = {
    world: {
      get entities() { return entities; },
      actions,
      spawn(t) {
        spawned.push({ ms, t });
        if (t.type === 'bullet-enemy') {
          entities.push(createBullet('bullet-enemy', t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h));
        } else if (t.type === 'bullet-player') {
          entities.push(createBullet('bullet-player', t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.w, t.h, {
            damage: t.damage, weapon: t.weapon, range: t.range, blast: t.blast,
          }));
        } else if (t.type === 'grenade-enemy') {
          entities.push(createEnemyGrenade(t.x ?? 0, t.y ?? 0, t.vx ?? 0, t.vy ?? 0, t.landY ?? t.y ?? 0));
        }
      },
      kill(e) { e.alive = false; },
      emit(e) { events.push(e); if (e.type === 'player-hit') h.hits++; },
      camera: { x: cameraX, halfView },
      arena,
    },
    entities, boss, hero, actions, events, spawned,
    ctx: { score: 0, lives: 3, onScoreChange() {}, onLivesChange(n) { h.lives = n; h.ctx.lives = n; }, onGameOver() {} },
    lives: 3, hits: 0, ms: 0,
    step(dt = DT) {
      ms += dt;
      h.ms = ms;
      for (const e of entities) if (e.alive) e.update(dt, h.world);
      processCollisions(h.world, h.ctx);
    },
  };
  return h;
}

/** Forces a wind-up to finish on the next update for the chosen attack. */
function armWindup(boss: FlyingBossEntity, attack: FlyingBossAttack): void {
  boss.midState = 'windup';
  boss.attack = attack;
  boss.stateMs = FLYING_WINDUP_MS;
  boss.telegraph = true;
  boss.vx = 0;
}

function bulletCentres(h: Harness, vy?: number): number[] {
  return h.entities.filter((e) => e.type === 'bullet-enemy' && e.alive && (vy === undefined || Math.abs(e.vy - vy) < 1e-6))
    .map((e) => e.x + e.w / 2);
}

describe('flying boss data and phases', () => {
  test('hitbox, hover and shared phase thresholds', () => {
    expect(FLYING_BOSS_W).toBe(5);
    expect(FLYING_BOSS_H).toBe(2);
    expect(FLYING_HOVER_Y).toBe(7);
    expect(bossPhaseFor(600, 600)).toBe(1);
    expect(bossPhaseFor(397, 600)).toBe(1);
    expect(bossPhaseFor(396, 600)).toBe(2);
    expect(bossPhaseFor(199, 600)).toBe(2);
    expect(bossPhaseFor(198, 600)).toBe(3);
    expect(bossPhaseFor(1, 600)).toBe(3);
    const h = harness({ bossHp: 600 });
    h.step();
    expect(h.boss.phase).toBe(1);
    h.boss.hp = 396;
    h.step();
    expect(h.boss.phase).toBe(2);
    h.boss.hp = 198;
    h.step();
    expect(h.boss.phase).toBe(3);
  });

  test('hovers around 7 with a small bob and never comes down while alive', () => {
    const h = harness();
    for (let i = 0; i < 200; i++) {
      h.step();
      expect(h.boss.y).toBeGreaterThanOrEqual(FLYING_HOVER_Y - FLYING_BOB_AMPLITUDE - 1e-9);
      expect(h.boss.y).toBeLessThanOrEqual(FLYING_HOVER_Y + FLYING_BOB_AMPLITUDE + 1e-9);
      expect(h.boss.y - h.hero.y - h.hero.h).toBeGreaterThan(1);
    }
  });

  test('with no live hero it hovers and never attacks', () => {
    const h = harness();
    h.hero.alive = false;
    for (let i = 0; i < 400; i++) h.step();
    expect(h.boss.telegraph).toBe(false);
    expect(h.boss.attack).toBeUndefined();
    expect(h.spawned).toHaveLength(0);
    expect(h.boss.midState).toBe('approach');
  });

  test('a phase change takes effect at the next attack', () => {
    const h = harness({ bossX: 37.5, heroX: 40, arena: { left: 0, right: 80 } });
    // drop to phase 2: next pattern starts with bombs, then aim
    h.boss.hp = 300;
    const seen: FlyingBossAttack[] = [];
    for (let i = 0; i < 1600; i++) {
      const before = h.boss.attack;
      h.step();
      if (h.boss.midState === 'windup' && h.boss.stateMs <= DT && h.boss.attack && h.boss.attack !== before) {
        seen.push(h.boss.attack);
        const a = h.boss.attack;
        if (a === 'bombs') h.boss.hp = 150; // next attack must start phase 3 with rain
        if (seen.length >= 2) break;
      }
    }
    expect(seen[0]).toBe('bombs');
    expect(seen[1]).toBe('rain');
  });
});

describe('flying boss approach and visibility', () => {
  test('it approaches the hero with sway and starts only after at least 900 ms', () => {
    const h = harness({ bossX: 37.5, heroX: 40, arena: { left: 0, right: 80 } });
    let windupAt = -1;
    for (let i = 0; i < 140; i++) {
      h.step();
      if (h.boss.midState === 'windup') { windupAt = h.ms; break; }
    }
    expect(windupAt).toBeGreaterThanOrEqual(FLYING_APPROACH_MIN_MS);
    expect(h.boss.attack).toBe('aim');
  });

  test('it gives up waiting for the station after 1800 ms on screen', () => {
    const h = harness({ bossX: 2.5, heroX: 60, arena: { left: 0, right: 90 }, cameraX: 40, halfView: 30 });
    let windupAt = -1;
    for (let i = 0; i < 200; i++) {
      h.step();
      if (h.boss.midState === 'windup') { windupAt = h.ms; break; }
    }
    expect(windupAt).toBeGreaterThanOrEqual(FLYING_APPROACH_MAX_MS);
    expect(windupAt).toBeLessThan(FLYING_APPROACH_MAX_MS + 100);
  });

  test('it never fires while off screen', () => {
    const h = harness({ bossX: 10, heroX: 10, arena: { left: 0, right: 90 }, cameraX: 0, halfView: 5 });
    for (let i = 0; i < 250; i++) h.step();
    expect(h.spawned).toHaveLength(0);
    expect(h.boss.midState).toBe('approach');
    // bring it into view: it starts a wind-up and fires
    h.world.camera = { x: 10, halfView: 5 };
    for (let i = 0; i < 150; i++) h.step();
    expect(h.spawned.length).toBeGreaterThan(0);
  });

  test('a wind-up needs the whole body in view, and stops when the hero leaves it behind', () => {
    const h = harness({ bossX: 10, heroX: 12, arena: { left: 0, right: 90 }, cameraX: 12.5, halfView: 12 });
    let warned = 0;
    for (let i = 0; i < 400; i++) {
      // the camera slides away from time to time, like a hero who runs
      h.world.camera = { x: 12.5 + (i % 100) * 0.13 * (i % 200 < 100 ? 1 : 0), halfView: 12 };
      const before = h.boss.midState;
      h.step();
      if (before === 'approach' && h.boss.midState === 'windup') {
        warned++;
        expect(h.boss.x).toBeGreaterThanOrEqual(h.world.camera.x - 12 - 0.02);
        expect(h.boss.x + h.boss.w).toBeLessThanOrEqual(h.world.camera.x + 12 + 0.02);
      }
    }
    expect(warned).toBeGreaterThan(0);
    // out of sight in the middle of a warning: no shot, back to approach
    armWindup(h.boss, 'aim');
    h.world.camera = { x: 80, halfView: 12 };
    const shots = h.spawned.length;
    h.step();
    expect(h.boss.midState).toBe('approach');
    expect(h.boss.telegraph).toBe(false);
    expect(h.spawned.length).toBe(shots);
  });

  test('it stays out of reach of a jumping hero and inside the arena', () => {
    const h = harness({ bossX: 37.5, heroX: 40, arena: { left: 0, right: 80 } });
    for (let i = 0; i < 600; i++) {
      h.step();
      expect(h.boss.x).toBeGreaterThanOrEqual(0);
      expect(h.boss.x + h.boss.w).toBeLessThanOrEqual(80);
      // hero jumps continuously and never overlaps the boss hitbox
      h.hero.y = 4.75; // near jump apex, feet at 4.75, head ~6.75
      expect(h.boss.y).toBeGreaterThan(h.hero.y + h.hero.h);
    }
  });
});

describe('aim attack', () => {
  test('locks the hero centre at the end of wind-up and fires 3 bullets 150 ms apart at 11 u/s', () => {
    const h = harness({ bossX: 20, heroX: 18, arena: { left: 0, right: 80 } });
    h.boss.facingRight = true;
    armWindup(h.boss, 'aim');
    // transition: first bullet fires at the end of the wind-up
    h.step();
    expect(h.spawned).toHaveLength(1);
    const lockedX = 18.5;
    const lockedY = 2;
    const first = h.spawned[0].t;
    expect(first.type).toBe('bullet-enemy');
    expect(Math.hypot(first.vx!, first.vy!)).toBeCloseTo(AIM_BULLET_SPEED, 6);
    // direction points at the locked hero centre from the chin gun
    const gunX = h.boss.facingRight ? h.boss.x + h.boss.w - 0.35 : h.boss.x + 0.35;
    const gunY = h.boss.y + 0.45;
    const dx = lockedX - gunX;
    const dy = lockedY - gunY;
    const len = Math.hypot(dx, dy);
    expect(first.vx! / AIM_BULLET_SPEED).toBeCloseTo(dx / len, 5);
    expect(first.vy! / AIM_BULLET_SPEED).toBeCloseTo(dy / len, 5);

    // move the hero: the locked target does not change
    h.hero.x = 60;
    h.step(AIM_SHOT_INTERVAL_MS);
    expect(h.spawned).toHaveLength(2);
    expect(h.spawned[1].ms).toBeGreaterThanOrEqual(AIM_SHOT_INTERVAL_MS);
    h.step(AIM_SHOT_INTERVAL_MS);
    expect(h.spawned).toHaveLength(3);
    expect(AIM_SHOT_COUNT).toBe(3);
    const second = h.spawned[1].t;
    expect(Math.hypot(second.vx!, second.vy!)).toBeCloseTo(AIM_BULLET_SPEED, 6);
    // both shots point at the same locked hero centre (the gun bobs slightly between shots)
    const dot = (first.vx! * second.vx! + first.vy! * second.vy!) / (AIM_BULLET_SPEED * AIM_BULLET_SPEED);
    expect(dot).toBeGreaterThan(0.99);
    // no more than three
    for (let i = 0; i < 100; i++) h.step();
    expect(h.spawned).toHaveLength(3);
  });

  test('a hero who runs away is missed', () => {
    const h = harness({ bossX: 24, heroX: 20, arena: { left: 0, right: 90 } });
    h.boss.facingRight = false;
    armWindup(h.boss, 'aim');
    h.step(); // lock on the stationary hero
    h.actions.left = true; // hero runs left at 8 u/s
    for (let i = 0; i < 150; i++) h.step();
    expect(h.hits).toBe(0);
    expect(h.hero.alive).toBe(true);
    expect(h.hero.x).toBeLessThan(20 - 8);
  });
});

describe('bombs attack', () => {
  test('drops at most 5 bombs every 6.5 units, vx/vy 0 at landY 1, one enemy-throw per bomb', () => {
    const h = harness({ bossX: 2.5, bossHp: 300, heroX: 40, arena: { left: 0, right: 90 }, halfView: 60 });
    armWindup(h.boss, 'bombs');
    h.step(); // first bomb at once
    expect(h.spawned).toHaveLength(1);
    for (let i = 0; i < 400; i++) h.step();
    const bombs = h.spawned.filter((s) => s.t.type === 'grenade-enemy');
    expect(BOMB_COUNT).toBe(5);
    expect(bombs).toHaveLength(BOMB_COUNT);
    for (const b of bombs) {
      expect(b.t.vx).toBe(0);
      expect(b.t.vy).toBe(0);
      expect(b.t.landY).toBe(BOMB_LAND_Y);
    }
    const centres = bombs.map((b) => b.t.x! + ENEMY_GRENADE_W / 2);
    for (let i = 1; i < centres.length; i++) {
      expect(Math.abs(centres[i] - centres[i - 1])).toBeCloseTo(BOMB_SPACING, 5);
    }
    const throws = h.events.filter((e) => e.type === 'enemy-throw');
    expect(throws).toHaveLength(BOMB_COUNT);
    expect(BOMB_FLY_SPEED).toBe(9);
  });

  test('stops at the arena wall before 5 bombs', () => {
    const h = harness({ bossX: 2.5, bossHp: 300, heroX: 60, arena: { left: 0, right: 16 }, halfView: 60 });
    armWindup(h.boss, 'bombs');
    h.step();
    for (let i = 0; i < 120 && h.boss.midState === 'attack'; i++) h.step();
    const bombs = h.spawned.filter((s) => s.t.type === 'grenade-enemy');
    expect(bombs.length).toBeLessThan(BOMB_COUNT);
    expect(h.boss.x + h.boss.w).toBeLessThanOrEqual(16 + 1e-9);
    expect(h.boss.midState).not.toBe('attack');
  });

  test('standing midway between two bombs takes no hit with the real collision code', () => {
    // control: standing on a bomb centre does hit
    for (const mode of ['gap', 'on'] as const) {
      const h = harness({ bossX: 2.5, bossHp: 300, heroX: 40, arena: { left: 0, right: 90 }, halfView: 60 });
      armWindup(h.boss, 'bombs');
      h.step();
      for (let i = 0; i < 80 && h.spawned.filter((s) => s.t.type === 'grenade-enemy').length < 2; i++) h.step();
      const bombs = h.spawned.filter((s) => s.t.type === 'grenade-enemy');
      expect(bombs.length).toBeGreaterThanOrEqual(2);
      const c0 = bombs[0].t.x! + ENEMY_GRENADE_W / 2;
      const c1 = bombs[1].t.x! + ENEMY_GRENADE_W / 2;
      const target = mode === 'gap' ? (c0 + c1) / 2 : c0;
      h.hero.x = target - h.hero.w / 2;
      h.hero.y = 1;
      h.hero.vx = 0;
      h.hero.vy = 0;
      h.hero.invincible = false;
      h.hero.onGround = true;
      for (let i = 0; i < 300; i++) {
        h.hero.invincible = false; // the hit we measure must land if it can
        h.step();
      }
      if (mode === 'gap') expect(h.hits).toBe(0);
      else expect(h.hits).toBeGreaterThan(0);
    }
  });
});

describe('rain attack', () => {
  test('two waves 1400 ms apart: rows at 12.5 falling at 8, columns every 1.4 over hero +-9, a gap 4 wide 3.5 off centre alternating sides', () => {
    const arena = { left: 0, right: 80 };
    const h = harness({ bossX: 37.5, bossHp: 150, heroX: 40, arena, halfView: 60 });
    armWindup(h.boss, 'rain');
    h.step();
    const wave1 = h.spawned.filter((s) => s.t.type === 'bullet-enemy');
    expect(wave1.length).toBeGreaterThan(3);
    for (const b of wave1) {
      expect(b.t.y).toBe(RAIN_Y);
      expect(b.t.vx).toBe(0);
      expect(b.t.vy).toBe(-RAIN_SPEED);
      expect(b.t.x! + RAIN_BULLET_W / 2).toBeGreaterThanOrEqual(40 - RAIN_HALF_WIDTH - 1e-6);
      expect(b.t.x! + RAIN_BULLET_W / 2).toBeLessThanOrEqual(40 + RAIN_HALF_WIDTH + 1e-6);
    }
    const centres1 = wave1.map((b) => b.t.x! + RAIN_BULLET_W / 2).sort((a, b) => a - b);
    // columns every 1.4 except the 4-unit gap
    for (let i = 1; i < centres1.length; i++) {
      const d = centres1[i] - centres1[i - 1];
      expect(d > RAIN_GAP - 0.2 || Math.abs(d - RAIN_COLUMN_STEP) < 1e-5).toBe(true);
    }
    const gap1 = findGap(centres1);
    expect(gap1.width).toBeGreaterThanOrEqual(RAIN_GAP);
    expect(Math.abs(gap1.centre - (40 + RAIN_GAP_OFFSET))).toBeLessThan(RAIN_COLUMN_STEP);

    // second wave 1400 ms later from the hero's centre at that time
    h.hero.x = 30;
    for (let i = 0; i < Math.floor(RAIN_WAVE_DELAY_MS / DT) + 1; i++) h.step();
    const wave2 = h.spawned.filter((s) => s.t.type === 'bullet-enemy').slice(wave1.length);
    expect(wave2.length).toBeGreaterThan(3);
    const centres2 = wave2.map((b) => b.t.x! + RAIN_BULLET_W / 2).sort((a, b) => a - b);
    const gap2 = findGap(centres2);
    expect(gap2.width).toBeGreaterThanOrEqual(RAIN_GAP);
    // second wave alternates to the other side of the hero centre (30.5)
    expect(Math.abs(gap2.centre - (30.5 - RAIN_GAP_OFFSET))).toBeLessThan(RAIN_COLUMN_STEP);
    const t1 = wave1[0].ms;
    const t2 = wave2[0].ms;
    expect(t2 - t1).toBeGreaterThanOrEqual(RAIN_WAVE_DELAY_MS);
    expect(t2 - t1).toBeLessThanOrEqual(RAIN_WAVE_DELAY_MS + DT + 1);
    expect(RAIN_WAVES).toBe(2);
  });

  test('gap uses the other side when the preferred side has no room', () => {
    const arena = { left: 0, right: 44 };
    const h = harness({ bossX: 20, bossHp: 150, heroX: arena.right - ARENA_WALL_MARGIN - 1, arena, halfView: 60, cameraX: 22 });
    // hero centre at right wall walk limit; wave 0 prefers +3.5 (out of room) -> uses -3.5
    armWindup(h.boss, 'rain');
    h.step();
    const wave1 = h.spawned.filter((s) => s.t.type === 'bullet-enemy');
    const centres = wave1.map((b) => b.t.x! + RAIN_BULLET_W / 2).sort((a, b) => a - b);
    const gap = findGap(centres);
    expect(gap.centre).toBeLessThan(arena.right - ARENA_WALL_MARGIN);
    expect(gap.centre).toBeGreaterThan(arena.left + ARENA_WALL_MARGIN);
  });

  test('for both waves and every walkable hero position, a hero moving at 8 u/s reaches the gap and takes no hit', () => {
    const arena = { left: 0, right: 44 };
    const minX = arena.left + ARENA_WALL_MARGIN;
    const maxX = arena.right - ARENA_WALL_MARGIN - 1;
    const starts: number[] = [];
    for (let x = minX; x <= maxX + 1e-9; x += 1) starts.push(x);
    if (starts[starts.length - 1] !== maxX) starts.push(maxX);

    for (const startX of starts) {
      const h = harness({ bossX: 20, bossHp: 150, heroX: startX, arena, halfView: 60, cameraX: 22 });
      h.boss.x = 19.5;
      armWindup(h.boss, 'rain');
      let targetGap = startX + 0.5;
      let waveCount = 0;
      let waveBulletCount = 0;
      let waveStartIndex = 0;
      const waveStarts: number[] = [];
      for (let i = 0; i < 3000 / DT; i++) {
        // move the hero at 8 u/s toward the current gap centre (hero centre = x + 0.5)
        const heroCx = h.hero.x + h.hero.w / 2;
        const diff = targetGap - heroCx;
        const move = 8 * (DT / 1000);
        h.actions.left = diff < -1e-6;
        h.actions.right = diff > 1e-6;
        if (Math.abs(diff) <= move) { h.actions.left = false; h.actions.right = false; }
        h.hero.invincible = false;
        h.step();
        // detect newly spawned rain columns
        const rainBullets = h.spawned.filter((s) => s.t.type === 'bullet-enemy' && s.t.vy === -RAIN_SPEED);
        if (rainBullets.length > waveBulletCount) {
          waveStarts.push(rainBullets[waveBulletCount].ms);
          const wave = rainBullets.slice(waveBulletCount);
          waveBulletCount = rainBullets.length;
          const centres = wave.map((b) => b.t.x! + RAIN_BULLET_W / 2).sort((a, b) => a - b);
          const gap = findGap(centres);
          expect(gap.width).toBeGreaterThanOrEqual(RAIN_GAP - 1e-6, `start ${startX} wave ${waveCount} gap width`);
          expect(gap.centre).toBeGreaterThanOrEqual(arena.left + ARENA_WALL_MARGIN + 0.5 - 1e-6, `start ${startX} gap left`);
          expect(gap.centre).toBeLessThanOrEqual(arena.right - ARENA_WALL_MARGIN - 0.5 + 1e-6, `start ${startX} gap right`);
          targetGap = gap.centre;
          waveCount++;
        }
        expect(h.hero.x).toBeGreaterThanOrEqual(minX - 1e-6);
        expect(h.hero.x).toBeLessThanOrEqual(maxX + 1e-6);
      }
      expect(waveCount, `start ${startX} waves`).toBe(RAIN_WAVES);
      expect(waveStarts[1] - waveStarts[0]).toBeGreaterThanOrEqual(RAIN_WAVE_DELAY_MS);
      expect(h.hits, `start ${startX}`).toBe(0);
      expect(waveStartIndex).toBe(0);
    }
  });
});

/** Largest gap between consecutive bullet centres across the row: width and centre. */
function findGap(sortedCentres: number[]): { width: number; centre: number } {
  let best = { width: -Infinity, centre: 0 };
  for (let i = 1; i < sortedCentres.length; i++) {
    const width = sortedCentres[i] - sortedCentres[i - 1] - RAIN_BULLET_W;
    if (width > best.width) best = { width, centre: (sortedCentres[i] + sortedCentres[i - 1]) / 2 };
  }
  return best;
}

describe('vertical fire damages the flying boss', () => {
  test('a pistol bullet fired straight up by the standing hero hits it', () => {
    const h = harness({ bossX: 18.5, heroX: 20, arena: { left: 0, right: 80 } });
    h.boss.x = h.hero.x + 0.5 - h.boss.w / 2; // hero aim-up muzzle under the boss
    h.actions.up = true;
    h.actions.shoot = true;
    const hpBefore = h.boss.hp;
    for (let i = 0; i < 120 && h.boss.hp === hpBefore; i++) h.step();
    expect(h.boss.hp).toBeLessThan(hpBefore);
    expect(h.boss.hp).toBe(hpBefore - 10);
  });
});

describe('flying boss visibility on phone views', () => {
  test.each([12, 13.3, 16, 20])('within 3 s it is fully in view for halfView %s', (halfView: number) => {
    const arena = createArena(stage3.bossTrigger.bossSpawnX, 245);
    const triggerCam = stage3.bossTrigger.x;
    const spawnX = bossSpawnInArena(stage3.bossTrigger.bossSpawnX, triggerCam, halfView, arena, FLYING_BOSS_W);
    const boss = createFlyingBoss(spawnX, stage3.bossTrigger.bossSpawnY, stage3.bossHp);
    const hero = createPlayer(245, 1);
    const actions = createActionMap();
    let cameraX = triggerCam;
    const entities: Entity[] = [boss, hero];
    const world: World = {
      entities, actions, spawn() {}, kill(e) { e.alive = false; }, emit() {},
      camera: { get x() { return cameraX; }, halfView }, arena,
    };
    let fullAt = -1;
    for (let ms = 0; ms < 3000; ms += DT) {
      boss.update(DT, world);
      const target = clampCameraCentre(hero.x + hero.w / 2 + 3, halfView, arena.left, arena.right);
      cameraX += (target - cameraX) * 0.1;
      const fully = boss.x >= cameraX - halfView - 1e-6 && boss.x + boss.w <= cameraX + halfView + 1e-6;
      if (fully && fullAt < 0) fullAt = ms + DT;
    }
    expect(fullAt).toBeGreaterThan(0);
    expect(fullAt).toBeLessThanOrEqual(3000);
    expect(boss.x).toBeGreaterThanOrEqual(cameraX - halfView - 1e-6);
    expect(boss.x + boss.w).toBeLessThanOrEqual(cameraX + halfView + 1e-6);
    expect(boss.x).toBeGreaterThanOrEqual(arena.left);
    expect(boss.x + boss.w).toBeLessThanOrEqual(arena.right);
  });
});
