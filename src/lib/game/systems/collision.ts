import type { Entity, World } from '../types.js';
import { onLifeLost, type PlayerEntity } from '../entities/player.js';
import { hurtVehicle } from './driving.js';
import type { VehicleEntity } from '../entities/vehicle.js';
import { giveWeapon, type WeaponHolder } from '../weapons.js';
import { blastVictims, distanceToHitbox } from './blast.js';
import { ENEMY_BLAST_RADIUS } from '../entities/enemy-grenade.js';
import { GRENADE_SPLASH_RADIUS } from '../entities/grenade.js';
import { GRENADE_CAP, type Reward } from '../rewards.js';
import { freePrisoner, PRISONER_POINTS } from '../entities/prisoner.js';
import { ENEMIES, isEnemy, type EnemyType } from '../enemies.js';
import { knifeVictims, KNIFE_POINTS_FACTOR } from './knife.js';
import { shieldBlocks, shieldContact } from './shield.js';
import { SHIELD_HIT_MS } from '../entities/shield-soldier.js';
import { inFightZone, isWhollyOnScreen } from './view-cull.js';

type DamageablePlayer = Entity & { invincibleTimer?: number; grenades?: number } & Partial<WeaponHolder>;

export function overlaps(a: Entity, b: Entity): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function inSplashRadius(grenade: Entity, target: Entity, radius: number): boolean {
  const cx = grenade.x + grenade.w / 2;
  const cy = grenade.y + grenade.h / 2;
  const tx = target.x + target.w / 2;
  const ty = target.y + target.h / 2;
  return Math.hypot(cx - tx, cy - ty) <= radius;
}

const SNAP_TOLERANCE = 0.5;

export function resolveTerrainLanding(player: Entity, terrain: Entity): void {
  const isGround = terrain.terrainKind === 'ground';
  const playerBottom = player.y;
  const terrainTop = terrain.y + terrain.h;

  // one-way platforms: only land when falling (vy <= 0) and coming from above
  if (!isGround && (player.vy > 0 || playerBottom < terrainTop - SNAP_TOLERANCE)) return;

  player.y = terrainTop;
  player.vy = 0;
  player.onGround = true;
}

export interface CollisionContext {
  score: number;
  lives: number;
  onScoreChange(points: number): void;
  onLivesChange(lives: number): void;
  onGameOver(): void;
  onStageClear?(): void;
}

/** Gives a reward item's content to the player. Grenades stop at GRENADE_CAP. */
function applyReward(player: Entity & { grenades?: number }, reward: Reward, ctx: CollisionContext): void {
  if (reward.kind === 'grenades') {
    player.grenades = Math.min(GRENADE_CAP, (player.grenades ?? 0) + reward.count);
  } else if (reward.kind === 'points') {
    ctx.onScoreChange(reward.points);
  }
}

export const BULLET_DAMAGE = 10;
export const GRENADE_DAMAGE = 50;
export const KNOCKBACK_VX = 8;
export const KNOCKBACK_VY = 5;
export const INVINCIBILITY_DURATION = 1500;

/** Points for a boss kill. Shared with game.ts, which awards it when a grenade finishes the boss. */
export const BOSS_POINTS = 5000;

const triggeredGates = new WeakSet<Entity>();

/** Kill a regular enemy and award its points (times factor: a knife kill is worth more). */
function killEnemy(world: World, ctx: CollisionContext, enemy: Entity, factor = 1): void {
  const info = ENEMIES[enemy.type as EnemyType];
  world.kill(enemy);
  world.emit({ type: 'enemy-death', x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2, kind: info.death });
  ctx.onScoreChange(info.points * factor);
}

/**
 * A knife swing lands: every ground enemy in reach dies at once. Runs before any pair is tested,
 * so a knifed enemy cannot hurt the hero in the same tick. The flag is cleared, so it lands once.
 */
function resolveKnifeStrike(world: World, ctx: CollisionContext): void {
  for (const player of world.entities) {
    if (!player.alive || player.type !== 'player' || !player.knifeStrike) continue;
    player.knifeStrike = false;
    for (const victim of knifeVictims(player, world.entities)) {
      killEnemy(world, ctx, victim, KNIFE_POINTS_FACTOR);
    }
  }
}

/**
 * An enemy grenade explodes: it dies, and the hero loses a life if the blast reaches him. The blast never
 * hurts enemies, the boss, prisoners or crates. A grenade hurts the hero at most once, since it dies here.
 */
function resolveEnemyBlasts(world: World, ctx: CollisionContext): void {
  for (const grenade of world.entities) {
    if (!grenade.alive || grenade.type !== 'grenade-enemy' || !grenade.detonate) continue;
    world.kill(grenade);
    const cx = grenade.x + grenade.w / 2;
    const cy = grenade.y + grenade.h / 2;
    for (const player of world.entities) {
      if (!player.alive || player.type !== 'player') continue;
      if (distanceToHitbox(cx, cy, player) > ENEMY_BLAST_RADIUS) continue;
      hurtPlayer(world, ctx, player, player.x + player.w / 2 < cx ? -1 : 1);
    }
  }
}

/**
 * A hero grenade reaches the end of its fuse: it dies and its blast hurts every live enemy and boss
 * within GRENADE_SPLASH_RADIUS of its centre once. The hero is never hurt by its own grenade.
 */
function resolvePlayerGrenades(world: World, ctx: CollisionContext): void {
  for (const grenade of world.entities) {
    if (!grenade.alive || grenade.type !== 'grenade' || !(grenade as Entity & { detonate?: boolean }).detonate) continue;
    world.kill(grenade);
    const cx = grenade.x + grenade.w / 2;
    const cy = grenade.y + grenade.h / 2;
    world.emit({ type: 'explosion', x: cx, y: cy, kind: 'grenade' });
    for (const victim of world.entities) {
      if (!victim.alive || victim === grenade) continue;
      if (isEnemy(victim.type)) {
        // a grenade works on everything the player can see, but never on an enemy out of view
        if (inSplashRadius(grenade, victim, GRENADE_SPLASH_RADIUS) && isWhollyOnScreen(victim, world)) killEnemy(world, ctx, victim);
      } else if (victim.type === 'boss') {
        if (!inSplashRadius(grenade, victim, GRENADE_SPLASH_RADIUS)) continue;
        const boss = victim as Entity & { hp: number };
        boss.hp -= GRENADE_DAMAGE;
        if (boss.hp <= 0) killBoss(world, boss);
      }
    }
  }
}

/** Kill the boss: the same steps whether a bullet, blast or grenade killed it. */
function killBoss(world: World, boss: Entity): void {
  world.kill(boss);
  world.emit({ type: 'enemy-death', x: boss.x + boss.w / 2, y: boss.y + boss.h / 2, kind: 'boss' });
}

/**
 * A rocket explodes at its centre: it dies, and every live enemy and boss within the blast radius is hurt once.
 * Victims are read after the rocket dies, so no entity is hit twice.
 */
function detonate(world: World, ctx: CollisionContext, rocket: Entity): void {
  const blast = rocket.blast!;
  const cx = rocket.x + rocket.w / 2;
  const cy = rocket.y + rocket.h / 2;
  world.kill(rocket);
  world.emit({ type: 'explosion', x: cx, y: cy, kind: 'rocket' });
  for (const victim of blastVictims(world.entities, cx, cy, blast.radius)) {
    if (victim.type === 'boss') {
      const boss = victim as Entity & { hp: number };
      boss.hp -= blast.damage;
      if (boss.hp <= 0) killBoss(world, boss);
    } else {
      if (!inFightZone(victim, world)) continue;
      killEnemy(world, ctx, victim);
    }
  }
}

/** A player bullet meets a regular enemy: a plain bullet kills it, a rocket detonates. */
function playerBulletHitsEnemy(world: World, ctx: CollisionContext, bullet: Entity, enemy: Entity): void {
  if (!inFightZone(enemy, world)) return; // beyond the zone: the bullet stops at the edge instead
  if (bullet.blast) { detonate(world, ctx, bullet); return; }
  if (shieldBlocks(enemy, bullet)) {
    // the shield stops the shot: no points, no damage, no flinch
    world.kill(bullet);
    enemy.shieldHitMs = SHIELD_HIT_MS;
    const at = shieldContact(enemy, bullet);
    world.emit({ type: 'shield-hit', x: at.x, y: at.y });
    return;
  }
  world.kill(bullet);
  killEnemy(world, ctx, enemy);
}

/** A player bullet meets the boss: a plain bullet takes its damage, a rocket detonates. */
function playerBulletHitsBoss(world: World, ctx: CollisionContext, bullet: Entity, boss: Entity): void {
  if (bullet.blast) { detonate(world, ctx, bullet); return; }
  world.kill(bullet);
  const target = boss as Entity & { hp: number };
  target.hp -= bullet.damage ?? BULLET_DAMAGE;
  if (target.hp <= 0) killBoss(world, boss);
}

/** The hero loses a life: knockback, i-frames, grenades and weapon reset. kbDir is the push direction (-1 left, 1 right). */
function hurtPlayer(world: World, ctx: CollisionContext, player: Entity, kbDir: number): void {
  if (player.invincible) return;
  const vehicle = (player as Entity & { vehicle?: VehicleEntity | null }).vehicle;
  if (vehicle) {
    hurtVehicle(world, player as PlayerEntity, vehicle);
    return;
  }
  player.vx = kbDir * KNOCKBACK_VX;
  // a hit never cuts a jump short: over a pit that would cost a second life
  player.vy = Math.max(player.vy, KNOCKBACK_VY);
  player.invincible = true;
  (player as DamageablePlayer).invincibleTimer = INVINCIBILITY_DURATION;
  onLifeLost(player as DamageablePlayer & WeaponHolder);
  world.emit({ type: 'player-hit' });
  const next = ctx.lives - 1;
  ctx.onLivesChange(next);
  if (next <= 0) { ctx.onGameOver(); world.emit({ type: 'game-over' }); }
}

export function processCollisions(world: World, ctx: CollisionContext): void {
  resolveKnifeStrike(world, ctx);
  resolvePlayerGrenades(world, ctx);
  resolveEnemyBlasts(world, ctx);
  const { entities } = world;

  for (let i = 0; i < entities.length; i++) {
    const a = entities[i];
    if (!a.alive) continue;

    for (let j = i + 1; j < entities.length; j++) {
      // a bullet that died on an earlier pair (or a blast that killed a) hits nothing more
      if (!a.alive) break;
      const b = entities[j];
      if (!b.alive) continue;
      if (!overlaps(a, b)) continue;

      // regular enemies meet only player bullets and the hero (either list order)
      const enemy = isEnemy(a.type) ? a : isEnemy(b.type) ? b : null;
      if (enemy) {
        const other = enemy === a ? b : a;
        if (other.type === 'bullet-player') playerBulletHitsEnemy(world, ctx, other, enemy);
        else if (other.type === 'player') {
          const driving = !!(other as Entity & { vehicle?: VehicleEntity | null }).vehicle;
          // the tank destroys every regular enemy it touches; only the soldiers cost no armour
          if (driving) killEnemy(world, ctx, enemy);
          if (!driving || !ENEMIES[enemy.type as EnemyType].crushable) hurtPlayer(world, ctx, other, other.x < enemy.x ? -1 : 1);
        }
        continue;
      }

      const pair = `${a.type}|${b.type}`;

      switch (pair) {
        // player bullet hits the boss — decrement HP (either pair order)
        case 'bullet-player|boss':
          playerBulletHitsBoss(world, ctx, a, b);
          break;
        case 'boss|bullet-player':
          playerBulletHitsBoss(world, ctx, b, a);
          break;

        // enemy bullet hits player
        case 'bullet-enemy|player':
        case 'player|bullet-enemy': {
          const bullet = a.type === 'bullet-enemy' ? a : b;
          const player = a.type === 'player' ? a : b;
          world.kill(bullet);
          // knockback: push away from the bullet's travel direction
          hurtPlayer(world, ctx, player, bullet.vx >= 0 ? -1 : 1);
          break;
        }

        // player touches the boss
        case 'player|boss':
        case 'boss|player': {
          const player = a.type === 'player' ? a : b;
          const boss = a.type === 'boss' ? a : b;
          hurtPlayer(world, ctx, player, player.x < boss.x ? -1 : 1);
          break;
        }

        // terrain landing
        case 'player|terrain':
        case 'terrain|player': {
          const player = a.type === 'player' ? a : b;
          const terrain = a.type === 'terrain' ? a : b;
          resolveTerrainLanding(player, terrain);
          break;
        }

        // weapon crate: the player takes the weapon (works while invincible); the crate is used up
        // reward items (grenades, points) are taken the same way, but only after their arming delay
        case 'player|pickup':
        case 'pickup|player': {
          const player = a.type === 'player' ? a : b;
          const crate = a.type === 'pickup' ? a : b;
          if ((crate.armMs ?? 0) > 0) break;
          const driving = !!(player as Entity & { vehicle?: VehicleEntity | null }).vehicle;
          const weaponCrate = !!crate.weapon || crate.reward?.kind === 'weapon';
          if (driving && weaponCrate) break;
          if (crate.reward && crate.reward.kind !== 'weapon') {
            applyReward(player as Entity & { grenades?: number }, crate.reward, ctx);
            world.kill(crate);
            world.emit({ type: 'pickup', x: crate.x, y: crate.y, reward: crate.reward.kind });
            break;
          }
          const weapon = crate.weapon;
          if (!weapon) break;
          giveWeapon(player as Entity & WeaponHolder, weapon);
          world.kill(crate);
          world.emit({ type: 'pickup', x: crate.x, y: crate.y, weapon });
          break;
        }

        // tied prisoner: the hero frees it once (works while invincible); it cheers, drops its reward and runs
        case 'player|prisoner':
        case 'prisoner|player': {
          const player = a.type === 'player' ? a : b;
          const prisoner = a.type === 'prisoner' ? a : b;
          if (prisoner.prisonerState !== 'tied') break;
          freePrisoner(prisoner);
          ctx.onScoreChange(PRISONER_POINTS);
          world.emit({ type: 'prisoner-freed', x: prisoner.x, y: prisoner.y });
          world.spawn({
            type: 'pickup', x: prisoner.x, y: prisoner.y, reward: prisoner.reward,
            facingRight: player.facingRight ?? true,
          });
          break;
        }

        // end gate
        case 'player|end-gate':
        case 'end-gate|player': {
          const gate = a.type === 'end-gate' ? a : b;
          // a boss-cleared gate opens only when the boss is dead (the arena now reaches the gate)
          if (world.entities.some((e) => e.type === 'boss' && e.alive)) break;
          if (!triggeredGates.has(gate)) {
            triggeredGates.add(gate);
            ctx.onStageClear?.();
          }
          break;
        }
      }
    }
  }
}
