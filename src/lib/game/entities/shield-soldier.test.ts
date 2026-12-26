import { test, expect, describe } from 'bun:test';
import { createShieldSoldier, SHIELD_LEASH, SHIELD_WINDUP_MS, SHIELD_BASH_MS, SHIELD_RECOVER_MS, SHIELD_TURN_MS } from './shield-soldier.js';
import { shieldBlocks } from '../systems/shield.js';
import { overlaps } from '../systems/collision.js';
import type { Entity, World } from '../types.js';

/** A shield soldier that already looks right (in the game the first tick turns him to the hero). */
function lookingRight(x: number, y: number) {
  const s = createShieldSoldier(x, y);
  s.facingRight = true;
  s.awake = true;
  return s;
}

function hero(x: number, y = 1): Entity {
  return { id: 999, type: 'player', x, y, vx: 0, vy: 0, w: 0.8, h: 1.8, alive: true, mesh: null, update() {} } as Entity;
}

function world(...es: Entity[]): World {
  return {
    entities: es,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn: () => {},
    kill: (e) => { e.alive = false; },
    emit: () => {},
    camera: { x: 0 },
  };
}

function bullet(vx: number, vy = 0, extra: Partial<Entity> = {}): Entity {
  return { id: 500, type: 'bullet-player', x: 0, y: 1, vx, vy, w: 0.4, h: 0.15, alive: true, mesh: null, update() {}, ...extra } as Entity;
}

/** Runs the shield soldier for ms in 10 ms steps. */
function run(e: ReturnType<typeof createShieldSoldier>, w: World, ms: number): void {
  for (let t = 0; t < ms; t += 10) e.update(10, w);
}

describe('shield soldier: blocking rule', () => {
  test('front bullets are blocked, facing right and left', () => {
    const right = lookingRight(50, 1);
    expect(shieldBlocks(right, bullet(-8))).toBe(true);
    const left = lookingRight(50, 1);
    left.facingRight = false;
    expect(shieldBlocks(left, bullet(8))).toBe(true);
  });

  test('shotgun pellets at +-12 degrees and the machine gun are blocked from the front', () => {
    const s = lookingRight(50, 1);
    const speed = 14;
    for (const deg of [12, -12]) {
      const a = (deg * Math.PI) / 180;
      expect(shieldBlocks(s, bullet(-speed * Math.cos(a), speed * Math.sin(a)))).toBe(true);
    }
    expect(shieldBlocks(s, bullet(-16))).toBe(true);
  });

  test('back bullets, vertical bullets, rockets and the shield down are not blocked', () => {
    const s = lookingRight(50, 1);
    expect(shieldBlocks(s, bullet(8))).toBe(false); // from behind
    expect(shieldBlocks(s, bullet(0, -8))).toBe(false); // from above
    expect(shieldBlocks(s, bullet(0, 8))).toBe(false); // from below
    expect(shieldBlocks(s, bullet(-8, 0, { blast: { radius: 3, damage: 60 } as never }))).toBe(false);
    s.shieldUp = false;
    expect(shieldBlocks(s, bullet(-8))).toBe(false);
  });

  test('a fast bullet is judged by direction, not by where it is', () => {
    const s = lookingRight(50, 1);
    // a fast bullet that starts behind the soldier but flies toward his front is still blocked by direction
    expect(shieldBlocks(s, bullet(-40, 0, { x: 40 }))).toBe(true);
  });
});

describe('shield soldier: states and timings', () => {
  test('idle until the hero is within 14 units, then walk', () => {
    const s = lookingRight(50, 1);
    const w = world(s, hero(70));
    run(s, w, 200);
    expect(s.shieldState).toBe('idle');
    const near = lookingRight(50, 1);
    run(near, world(near, hero(60)), 100);
    expect(near.shieldState).toBe('walk');
  });

  test('windup holds 600 ms with telegraph, then bash, recover and walk again', () => {
    const s = lookingRight(50, 1);
    s.shieldState = 'walk';
    // gap 1.0 <= 2.4 at the start; far enough that the bash does not carry him past the hero
    const w = world(s, hero(s.x + s.w + 1.0));
    s.update(10, w);
    expect(s.shieldState).toBe('windup');
    expect(s.telegraph).toBe(true);
    run(s, w, SHIELD_WINDUP_MS - 20);
    expect(s.shieldState).toBe('windup');
    expect(s.telegraph).toBe(true);
    run(s, w, 40);
    expect(s.shieldState).toBe('bash');
    expect(s.telegraph).toBe(false);
    run(s, w, SHIELD_BASH_MS + 10);
    expect(s.shieldState).toBe('recover');
    expect(s.shieldUp).toBe(false);
    run(s, w, SHIELD_RECOVER_MS + 10);
    expect(['idle', 'walk', 'windup']).toContain(s.shieldState);
    expect(s.shieldUp).toBe(true);
  });

  test('every bash is preceded by a full telegraphed windup', () => {
    const s = lookingRight(50, 1);
    const h = hero(s.x + s.w + 1.0);
    const w = world(s, h);
    let warned = 0;
    let bashes = 0;
    for (let t = 0; t < 8000; t += 10) {
      const before: string = s.shieldState;
      s.update(10, w);
      h.x = s.x + s.w + 1.0; // stays in front of him
      const now: string = s.shieldState;
      if (now === 'bash' && before !== 'bash') {
        bashes++;
        expect(warned).toBeGreaterThanOrEqual(SHIELD_WINDUP_MS - 10);
        warned = 0;
      }
      if (s.telegraph) warned += 10;
    }
    expect(bashes).toBeGreaterThan(2);
  });

  test('the bash reaches a hero who stands still and misses one who backs away', () => {
    const touched = (heroSpeed: number): boolean => {
      const s = lookingRight(50, 1);
      const h = hero(s.x + s.w + 2.0);
      const w = world(s, h);
      let hit = false;
      for (let t = 0; t < SHIELD_WINDUP_MS + SHIELD_BASH_MS + 50; t += 10) {
        if (s.shieldState === 'bash') h.x += heroSpeed * 0.01;
        s.update(10, w);
        if (overlaps(s, h)) hit = true;
      }
      expect(s.shieldState).toBe('recover');
      return hit;
    };
    expect(touched(0)).toBe(true);
    expect(touched(8)).toBe(false); // the hero's run speed
  });

  test('turn delay: the hero behind him must stay for 700 ms before he turns', () => {
    const s = lookingRight(50, 1);
    s.shieldState = 'walk';
    const behind = hero(s.x - 2);
    const w = world(s, behind);
    run(s, w, SHIELD_TURN_MS - 50);
    expect(s.facingRight).toBe(true);
    run(s, w, 100);
    expect(s.facingRight).toBe(false);
  });

  test('a hero that goes back in front resets the turn timer', () => {
    const s = lookingRight(50, 1);
    s.shieldState = 'walk';
    const b = hero(s.x - 2);
    const f = hero(s.x + 3);
    run(s, world(s, b), 500);
    run(s, world(s, f), 10);
    run(s, world(s, b), 500);
    expect(s.facingRight).toBe(true);
  });

  test('leash: walks no further than 10 units from home and stops at the edge', () => {
    const s = lookingRight(50, 1);
    s.shieldState = 'walk';
    const w = world(s, hero(64));
    run(s, w, 20000);
    expect(s.x).toBeLessThanOrEqual(50 + SHIELD_LEASH + 1e-9);
    expect(s.x).toBeGreaterThan(50 + SHIELD_LEASH - 0.1);
    expect(s.shieldState).toBe('idle'); // he stands there, he does not walk on the spot
    expect(s.vx).toBe(0);
  });

  test('bash is clamped to the leash', () => {
    const s = lookingRight(50, 1);
    s.x = 50 + SHIELD_LEASH - 0.1;
    s.shieldState = 'bash';
    run(s, world(s, hero(s.x + 1.5)), SHIELD_BASH_MS);
    expect(s.x).toBeLessThanOrEqual(50 + SHIELD_LEASH + 1e-9);
  });

  test('no attack when the hero is on a platform above', () => {
    const s = lookingRight(50, 1);
    s.shieldState = 'walk';
    const above = hero(s.x + s.w + 0.5, 6);
    run(s, world(s, above), 1000);
    expect(s.shieldState).not.toBe('windup');
  });
});

describe('shield soldier: as he enters the screen', () => {
  test('his first tick points the shield at the hero, on either side, with no turn delay', () => {
    for (const [heroX, right] of [[37, false], [63, true]] as const) {
      const s = createShieldSoldier(50, 1);
      s.update(16, world(hero(heroX), s));
      expect(s.facingRight).toBe(right);
      expect(shieldBlocks(s, bullet(right ? -20 : 20))).toBe(true);
    }
  });
});
