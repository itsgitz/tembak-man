// Driving rules for the KURA tank. Pure game core: no svelte, no three.
// The hero stays the only actor: while driving, the player entity carries the tank hitbox,
// and the vehicle copies the player. Avoids importing entities/player.ts at runtime (no cycle).

import type { Entity, World } from '../types.js';
import type { PlayerEntity } from '../entities/player.js';
import type { VehicleEntity } from '../entities/vehicle.js';
import { VEHICLE_W, VEHICLE_H, VEHICLE_UP_MUZZLE_DX, VEHICLE_UP_MUZZLE_Y } from '../entities/vehicle.js';
import { WEAPONS } from '../weapons.js';

const GRAVITY = 30;
export const HERO_W = 1;
const HERO_STAND_H = 2; // matches STAND_H in entities/player.ts
const PUMP = 10; // exit throw upward speed

export const DRIVE_SPEED = 7;
export const DRIVE_JUMP_FORCE = 10;
export const DRIVE_MG_COOLDOWN_MS = 120;
export const DRIVE_CANNON_COOLDOWN_MS = 1200;
export const DRIVE_MG_DAMAGE = 5;
export const DRIVE_MG_SPEED = 26;
export const DRIVE_CANNON_SPEED = 18;
export const DRIVE_CANNON_BLAST = { radius: 3, damage: 40 } as const;
export const EXIT_INVINCIBILITY_MS = 800;
/** Getting out protects the hero at most once in this time. */
export const EXIT_GUARD_MS = 5000;
export const DESTROY_INVINCIBILITY_MS = 2000;

// Bullet hitboxes along the flight (matching the hero's default bullet sizes).
const MG_W = 0.4;
const MG_H = 0.15;
const UP_W = 0.2;
const UP_H = 0.5;
const CANNON_W = 0.9;
const CANNON_H = 0.35;
// Cannon shell spawns at the turtle's mouth height above the tank bottom.
const CANNON_MOUTH_Y = 1.4;

/** Previous tick's held `up`, per player. Rising edge boards the tank. */
const lastUp = new WeakMap<Entity, boolean>();

function overlaps(a: Entity, b: Entity): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function setInvincible(player: PlayerEntity, ms: number): void {
  const remaining = player.invincible ? player.invincibleTimer : 0;
  player.invincible = true;
  player.invincibleTimer = Math.max(remaining, ms);
}

/** Board an empty live tank when the hero is on the ground, overlaps it, and `up` is newly pressed. */
export function tryBoard(player: PlayerEntity, world: World): boolean {
  const up = !!world.actions.up;
  const prev = lastUp.get(player) ?? false;
  lastUp.set(player, up);
  if (!up || prev) return false;
  if (player.vehicle || !player.onGround) return false;
  for (const e of world.entities) {
    if (!e.alive || e.type !== 'vehicle') continue;
    const vehicle = e as VehicleEntity;
    if (vehicle.occupied) continue;
    if (!overlaps(player, vehicle)) continue;
    vehicle.occupied = true;
    player.vehicle = vehicle;
    player.x = vehicle.x;
    player.y = vehicle.y;
    player.w = VEHICLE_W;
    player.h = VEHICLE_H;
    player.vx = 0;
    player.vy = 0;
    player.facingRight = vehicle.facingRight;
    player.crouching = false;
    player.knifeMs = 0;
    player.knifeStrike = false;
    player.aimUp = false;
    player.muzzleFlash = 0;
    vehicle.aimUp = false;
    vehicle.muzzleFlash = 0;
    world.emit({ type: 'vehicle-enter' });
    return true;
  }
  return false;
}

/** Eject the hero to the top of the tank. Never shortens a longer invincibility timer. */
function eject(player: PlayerEntity, vehicle: VehicleEntity, world: World, invincibleMs: number, emitExit: boolean): void {
  const wasOccupied = vehicle.occupied;
  vehicle.occupied = false;
  vehicle.vx = 0;
  vehicle.vy = 0;
  vehicle.muzzleFlash = 0;
  vehicle.flashMs = 0;
  vehicle.aimUp = false;
  player.vehicle = null;
  player.w = HERO_W;
  player.h = HERO_STAND_H;
  player.x = vehicle.x + (vehicle.w - HERO_W) / 2;
  player.y = vehicle.y + vehicle.h;
  player.vx = 0;
  player.vy = PUMP;
  player.onGround = false;
  player.crouching = false;
  player.aimUp = false;
  player.knifeMs = 0;
  player.knifeStrike = false;
  player.muzzleFlash = 0;
  if (invincibleMs > 0) setInvincible(player, invincibleMs);
  if (emitExit && wasOccupied) world.emit({ type: 'vehicle-exit' });
}

/** Get out: `up` held plus a `jump` press while the tank is on the ground. That press does not jump. */
export function leaveVehicle(player: PlayerEntity, vehicle: VehicleEntity, world: World): void {
  const guarded = vehicle.exitGuardMs <= 0;
  if (guarded) vehicle.exitGuardMs = EXIT_GUARD_MS;
  eject(player, vehicle, world, guarded ? EXIT_INVINCIBILITY_MS : 0, true);
}

/** One tick of driving: movement, jump, machine gun, cannon and exit. */
export function updateDriving(player: PlayerEntity, vehicle: VehicleEntity, world: World, dt: number): void {
  const { actions } = world;
  lastUp.set(player, !!actions.up);
  if (!vehicle.alive) { eject(player, vehicle, world, DESTROY_INVINCIBILITY_MS, false); return; }

  if (vehicle.mgCooldown > 0) vehicle.mgCooldown = Math.max(0, vehicle.mgCooldown - dt);
  if (vehicle.cannonCooldown > 0) vehicle.cannonCooldown = Math.max(0, vehicle.cannonCooldown - dt);
  if (vehicle.muzzleFlash > 0) vehicle.muzzleFlash = Math.max(0, vehicle.muzzleFlash - dt);

  // onGround stays true after a drive off a ledge, but vy is 0 only after a landing
  const grounded = player.onGround && player.vy === 0;

  // exit first: the same jump press must not make the tank jump
  if (actions.up && actions.jump && grounded) {
    leaveVehicle(player, vehicle, world);
    return;
  }

  if (player.invincible) {
    player.invincibleTimer -= dt;
    if (player.invincibleTimer <= 0) player.invincible = false;
  }

  player.crouching = false;
  player.knifeMs = 0;
  player.knifeStrike = false;
  player.muzzleFlash = 0;
  player.w = VEHICLE_W;
  player.h = VEHICLE_H;
  player.aimUp = !!actions.up;
  vehicle.aimUp = player.aimUp;

  if (actions.jump && grounded) {
    player.vy = DRIVE_JUMP_FORCE;
    player.onGround = false;
    world.emit({ type: 'jump' });
  }

  if (actions.left) { player.vx = -DRIVE_SPEED; player.facingRight = false; }
  else if (actions.right) { player.vx = DRIVE_SPEED; player.facingRight = true; }
  else player.vx = 0;

  player.vy -= GRAVITY * (dt / 1000);
  player.x += player.vx * (dt / 1000);
  player.y += player.vy * (dt / 1000);

  const dir = player.facingRight ? 1 : -1;
  // the raised muzzle
  const cx = player.x + player.w / 2 + dir * VEHICLE_UP_MUZZLE_DX;
  const upY = player.y + VEHICLE_UP_MUZZLE_Y;

  // hull machine gun: unlimited, 120 ms between shots
  if (actions.shoot && vehicle.mgCooldown <= 0) {
    vehicle.mgCooldown = DRIVE_MG_COOLDOWN_MS;
    vehicle.weapon = 'machinegun';
    const flash = WEAPONS.machinegun.flashMs;
    vehicle.muzzleFlash = flash;
    vehicle.flashMs = flash;
    if (player.aimUp) {
      world.spawn({
        type: 'bullet-player', x: cx - UP_W / 2, y: upY - UP_H / 2,
        vx: 0, vy: DRIVE_MG_SPEED, w: UP_W, h: UP_H,
        damage: DRIVE_MG_DAMAGE, weapon: 'machinegun',
      });
      world.emit({ type: 'shoot', x: cx, y: upY, weapon: 'machinegun' });
    } else {
      const bx = player.x + (player.facingRight ? player.w : -MG_W);
      const by = player.y + 0.8;
      world.spawn({
        type: 'bullet-player', x: bx, y: by,
        vx: dir * DRIVE_MG_SPEED, vy: 0, w: MG_W, h: MG_H,
        damage: DRIVE_MG_DAMAGE, weapon: 'machinegun',
      });
      world.emit({ type: 'shoot', x: bx, y: by, weapon: 'machinegun' });
    }
  }

  // cannon (replaces grenades): 1 shell, 1200 ms between shots, blast radius 3 / damage 40
  if (actions.grenade && vehicle.cannonCooldown <= 0 && vehicle.shells > 0) {
    vehicle.shells -= 1;
    vehicle.cannonCooldown = DRIVE_CANNON_COOLDOWN_MS;
    vehicle.weapon = 'rocket';
    const flash = WEAPONS.rocket.flashMs;
    vehicle.muzzleFlash = flash;
    vehicle.flashMs = flash;
    const blast = { radius: DRIVE_CANNON_BLAST.radius, damage: DRIVE_CANNON_BLAST.damage };
    if (player.aimUp) {
      world.spawn({
        type: 'bullet-player', x: cx - CANNON_H / 2, y: upY - CANNON_W / 2,
        vx: 0, vy: DRIVE_CANNON_SPEED, w: CANNON_H, h: CANNON_W,
        damage: 0, weapon: 'rocket', blast,
      });
      world.emit({ type: 'shoot', x: cx, y: upY, weapon: 'rocket' });
    } else {
      const bx = player.x + (player.facingRight ? player.w : -CANNON_W);
      const mouthY = player.y + CANNON_MOUTH_Y;
      world.spawn({
        type: 'bullet-player', x: bx, y: mouthY - CANNON_H / 2,
        vx: dir * DRIVE_CANNON_SPEED, vy: 0, w: CANNON_W, h: CANNON_H,
        damage: 0, weapon: 'rocket', blast,
      });
      world.emit({ type: 'shoot', x: player.facingRight ? player.x + player.w : player.x, y: mouthY, weapon: 'rocket' });
    }
  }
}

/** A hit on the driven tank: costs 1 armour, not a life. At 0 hp it explodes and ejects the hero. */
export function hurtVehicle(world: World, player: PlayerEntity, vehicle: VehicleEntity): void {
  if (player.invincible) return;
  vehicle.hp -= 1;
  world.emit({ type: 'vehicle-hit' });
  if (vehicle.hp > 0) {
    setInvincible(player, EXIT_INVINCIBILITY_MS);
    return;
  }
  vehicle.hp = 0;
  vehicle.x = player.x;
  vehicle.y = player.y;
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  vehicle.alive = false;
  vehicle.occupied = false;
  eject(player, vehicle, world, DESTROY_INVINCIBILITY_MS, false);
  world.emit({ type: 'explosion', x: cx, y: cy, kind: 'boss' });
  world.emit({ type: 'vehicle-destroyed' });
}

/** Copy the driven hero's hitbox and motion onto the vehicle. Call after collisions and clamps. */
export function syncVehicle(player: PlayerEntity, vehicle: VehicleEntity): void {
  vehicle.x = player.x;
  vehicle.y = player.y;
  vehicle.vx = player.vx;
  vehicle.vy = player.vy;
  vehicle.w = player.w;
  vehicle.h = player.h;
  vehicle.onGround = player.onGround;
  vehicle.facingRight = player.facingRight;
  vehicle.aimUp = player.aimUp;
  vehicle.occupied = player.vehicle === vehicle;
}
