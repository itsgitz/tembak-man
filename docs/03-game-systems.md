# Game Systems

## Entity Model

All game objects are plain objects conforming to the `Entity` interface stored in a flat array. No ECS framework — at the scale of dozens of entities, a flat array with a dead-sweep is simpler and fast enough.

```typescript
interface Entity {
  id: number
  type: EntityType
  x: number
  y: number
  vx: number           // velocity x (world units/sec)
  vy: number           // velocity y
  w: number            // AABB width
  h: number            // AABB height
  alive: boolean
  mesh: unknown        // opaque Three.js mesh handle — game core does not import Three
  update(dt: number, world: World): void
}

type EntityType =
  | 'player'
  | 'enemy-soldier'
  | 'enemy-shield'
  | 'enemy-turret'
  | 'enemy-drone'
  | 'enemy-thrower'
  | 'grenade-enemy'
  | 'bullet-player'
  | 'bullet-enemy'
  | 'grenade'
  | 'boss'
  | 'terrain'
```

`World` is a lightweight context object passed to every `update()` call:

```typescript
interface World {
  entities: Entity[]
  actions: ActionMap         // current input state
  spawn(template: EntityTemplate): void
  kill(entity: Entity): void
  camera: { x: number }     // for spawn-as-you-go decisions
}
```

**Dead-sweep:** at the end of each `update()` pass, filter `entities` to remove `alive === false` entries. The render layer's dead-sweep hook then calls `dispose()` on their mesh handles.

## AABB Collision

All collision uses axis-aligned bounding boxes. No rotation, no complex geometry — sufficient for a side-scrolling MVP.

```typescript
function overlaps(a: Entity, b: Entity): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  )
}
```

### Collision Pair Matrix

Only meaningful pairs are tested. Brute-force O(n²) over ~50 entities is negligible.

| A | B | Effect |
|---|---|--------|
| `player` | `enemy-*` | Player loses life; enemy knockback |
| `player` | `boss` | Player loses life |
| `bullet-player` | `enemy-*` | Enemy takes damage; bullet dies |
| `bullet-player` | `boss` | Boss takes damage; bullet dies |
| `bullet-enemy` | `player` | Player loses life; bullet dies |
| `grenade` (radius) | `enemy-*` / `boss` | Splash damage to all in radius; grenade dies |
| `player` | `terrain` | Platform landing / wall stop (resolve overlap, zero velocity component) |
| `player` | `end-gate` | Trigger stage-clear |

**Terrain resolution:** when player overlaps terrain from above, set `player.y = terrain.y + terrain.h` and `player.vy = 0` (landing). Side and ceiling collisions use equivalent axis resolution.

**Grenade splash:** grenade uses a radius check (circle approximation), not AABB:
```typescript
function inSplashRadius(grenade: Entity, target: Entity, radius: number): boolean {
  const cx = grenade.x + grenade.w / 2
  const cy = grenade.y + grenade.h / 2
  const tx = target.x + target.w / 2
  const ty = target.y + target.h / 2
  return Math.hypot(cx - tx, cy - ty) <= radius
}
```

## Input System

### Action Map

Unified abstraction decoupling input source from game logic:

```typescript
interface ActionMap {
  left: boolean
  right: boolean
  jump: boolean        // edge: true only first frame key is pressed (Space)
  shoot: boolean       // held: true while key held
  grenade: boolean     // edge: true only first frame
  up: boolean          // held: aim straight up (ArrowUp / W, touch stick pushed up); optional for older test worlds
  down: boolean        // held: crouch on the ground (ArrowDown / S, touch stick pushed down)
}
```

**Held vs edge semantics:**
- `left`, `right`, `up`, `down`, `shoot` — held (true while key/button is down; `consumeEdges` never clears them)
- `jump`, `grenade` — edge (true for exactly one `update()` tick after press; reset after consumed)

Game core reads only `ActionMap` — it never calls `addEventListener` or reads DOM touch state directly.

### Keyboard Adapter

```
ArrowLeft / A  →  actions.left
ArrowRight / D →  actions.right
ArrowUp / W    →  actions.up (held: aim straight up)
ArrowDown / S  →  actions.down (held: crouch)
Space          →  actions.jump (edge)
Z / X          →  actions.shoot
C              →  actions.grenade (edge)
```

Single letters are lower-cased on keydown and keyup, so Caps Lock and Shift still match.
On window `blur`, all held actions are released so keys cannot stick.

### Crouch

While `down` is held on the ground, the hero crouches.
- Crouch needs `vy === 0` as well as `onGround`. Landing sets `vy` to 0 on every ground tick. After a walk off a ledge `onGround` is stale, but `vy` is not 0, so the hero counts as in the air.
- Hitbox: height `CROUCH_H` (1.2) instead of `STAND_H` (2). The origin stays at the feet.
- No run: `vx` is 0. Left and right still turn the hero.
- Down wins over up: no aim-up while crouched.
- Horizontal shots leave from `CROUCH_MUZZLE_Y` (0.5 up from the feet). Grenades are thrown from `y + 0.6`.
- In the air, down does nothing: no `vx` change and no hitbox change.
- A jump stands the hero up in the same tick, and the jump runs before the movement step.
- Soldier bullets spawn at `SOLDIER_MUZZLE_Y` (1.5 up), above the crouched top (1.2), so a crouch dodges them.
- Art: `buildPlayerFrames` composites `crouchIdle` and `crouchShoot`, with the `crouch` legs. `drawTorsoCrouch` lowers the body by 9 px, the head by 15 px (3 px forward), and the gun by `CROUCH_GUN_DROP` (7 px).

### Soldier

- Soldier (`entities/enemies.ts`): advances toward the hero at `SOLDIER_ADVANCE_SPEED` 3 u/s when the hero is within `SOLDIER_ADVANCE_RANGE` 26 horizontally. Stops at hitbox-edge gap `SOLDIER_STOP_GAP` 6.5, plus `SOLDIER_STOP_STEP` 2.4 per slot in a spawned group (a pair keeps about 1.6 units between hitboxes). Resumes when the hero moves `SOLDIER_RESUME_GAP` 2 past the stop gap. Never retreats; if the hero is closer he stands and shoots. Leash `SOLDIER_LEASH` 14 both ways from spawn. Patrols around where he stands when the hero is out of range or dead (`patrolRange` still works).
- Ground safety: on the first update he finds the terrain carrying his feet and clamps x to it with `SOLDIER_GROUND_MARGIN` 0.3 (no terrain in the world: no clamp). He never walks over a pit or off a platform and never jumps.
- `facingRight` points at the hero (or patrol direction); the mesh uses it so the walk cycle only plays while moving and he does not moonwalk.
- Shooting: alert when the hero is within `alertRange` 12 and `isOnScreen`; first shot at least `SOLDIER_FIRST_SHOT_MS` 700 ms after becoming alert, then every 2000 ms. He can shoot while advancing. Bullet speed and `SOLDIER_MUZZLE_Y` stay the same, so a crouch still dodges it.
- Arenas: `game.ts` passes advance bounds to spawns. A soldier spawned outside an upcoming mid-boss or boss arena stops at its border; one spawned inside keeps the old patrol, so arena fights do not get more regular soldiers.

### Shield soldier

- Shield soldier (`entities/shield-soldier.ts`, `systems/shield.ts`): a riot shield stops plain bullets that fly toward his front (judged by direction, not position). Bullets from above, below or behind, and rockets, pass. States: idle (wakes within 14), walk (1.8/s, leash 10 from spawn), windup (600 ms, telegraphed, stands still), bash (240 ms at 10/s, body contact hurts), recover (900 ms, shield down). He turns only after the hero stays behind him 700 ms. A blocked bullet emits `shield-hit` (spark, clang, no points). Knife, grenade and blast kill him.

### Aim up

While `up` is held, the player fires straight up instead of forward.
- Bullet: `vx 0`, `vy 20`, hitbox 0.2 × 0.5, centred on the raised muzzle (`AIM_UP_MUZZLE_DX`, `AIM_UP_MUZZLE_Y` in `entities/player.ts`, 0.75 right and 2.25 up from the feet).
- Works standing, running, jumping, facing either way.
- `bullet.ts` culls any bullet above `VIEW_TOP` (13).
- Fight zone (`systems/view-cull.ts`): `fightInset(halfView) = max(3, halfView / 3)`; `fightRightEdge(cameraX, halfView, arenaActive)` is `cameraX + halfView` in an arena, else `cameraX + halfView - fightInset(halfView)`. Player bullets that move left are culled at the screen edge and, when moving right with `|vx| >= |vy|`, when their leading side `x + w` passes the fight right edge. Up shots and up-fired shotgun pellets are not cut at either side. Enemy bullets keep `halfView + 16` (enemies fire from off screen). `inFightZone` filters regular-enemy bullet and rocket victims so nothing beyond the zone is hurt. A hero grenade reaches every enemy wholly on the screen (`isWhollyOnScreen`). `fade` shrinks a player bullet over the last 1.5 units before its edge; the renderer scales the pooled mesh and resets it on reuse. `isOnScreen` requires soldier, turret, drone and thrower to be wholly inside the fight zone, the same rule that lets bullets hurt them. A shield soldier needs no such rule: he strikes only next to the hero. Soldiers keep `SOLDIER_SPACING` between them.

### Grenade ammo

- Each life starts with `MAX_GRENADES` (10) grenades. A throw uses one. At 0 the throw does nothing: no event, no cooldown.
- Refill to 10 at stage start, on pit respawn, and after a hit that costs a life.
- A pit fall (`player.y < PIT_DEATH_Y`) kills the hero, costs one life, emits `player-hit`, and with lives left spawns a fresh player at `systems/respawn.ts` `pitRespawnX(stage.ground, deathCx, heroW)`: the ground segment with the greatest right edge at or before the hero's centre x, at `right - 4 - heroW` but never before `segment.x + 1` (or 5 if none). During a boss fight the respawn stays at `arena.left + ARENA_WALL_MARGIN`. The new hero faces right, starts at y = 1, and is invincible for `RESPAWN_INVINCIBILITY_MS` 2000 ms. The camera follows by its normal easing. Platforms in a pit do not count.
- `gameState.grenades` mirrors the player value each update, for the HUD.

Listens to `keydown`/`keyup`. Sets held flags immediately. For edge actions, sets flag on `keydown` and expects game core to consume (reset) it after one tick.

### Weapons and pickups

- `weapons.ts` holds the weapon data. Pistol: 200 ms, damage 10, speed 20, unlimited ammo. Machine gun: 80 ms, damage 6, speed 26, 100 rounds from a crate, 200 at most, 56 ms muzzle flash, no smoke. Shotgun: 560 ms, five pellets at -12..12 degrees, damage 8 each, 9-unit `range`, 20 rounds, 40 at most. Rocket: 800 ms, speed 15, `blast` of radius 3 and damage 60, 10 rounds, 20 at most.
- The player fires from `WEAPONS[weapon]`. One round per trigger pull. At 0 rounds the pistol returns.
- A crate (`type 'pickup'`) gives its weapon on touch. The same weapon adds rounds up to the maximum; a different weapon replaces the held one. A pickup works while invincible.
- Losing a life (bullet, touch) or a pit death returns the pistol and refills grenades.
- Boss damage per bullet: `bullet.damage`, so the machine gun does 6 and the pistol 10. A rocket does no direct damage; its blast does 60 to the boss once.
- `range` ends a bullet after that many units (`travelled`). `blast` makes a bullet explode on contact (`systems/blast.ts`, `collision.ts` `detonate`): the rocket dies, every live soldier, turret, drone and boss whose hitbox is within the radius is hurt once, and the hero is not hurt. A blast boss kill runs the same steps as a bullet kill.
- Ammo is low at 20 % of the start ammo or less (`isLowAmmo`): the HUD count turns red.

### Knife at close range

- `systems/knife.ts` (pure): `KNIFE_RANGE` 1.8 (gap from the hero's front edge to the enemy's near edge), `KNIFE_MS` 210 (swing), `KNIFE_COOLDOWN_MS` 300, `KNIFE_POINTS_FACTOR` 2. `knifeVictims(player, entities)` returns the live `enemy-soldier` and `enemy-turret` whose height overlaps the hero's, on the facing side, within range. An enemy that overlaps the hero's body counts as in front; one fully behind does not. Drones, the boss and prisoners are never victims.
- `entities/player.ts`: with `actions.shoot` held, not aiming up, and a victim in reach, the hero starts a swing when `knifeCooldown` is 0. It sets `knifeMs`, `knifeCooldown` and `knifeStrike`, and emits `knife` at the front edge. No bullet, no ammo. While `knifeMs` runs the gun waits; when it ends and no victim is in reach, the held button fires the gun again. The rocket's cooldown does not block the knife.
- `systems/collision.ts` `resolveKnifeStrike` runs first in `processCollisions`: for a player with `knifeStrike`, the flag is cleared and every victim dies through `killEnemy` with points times the factor. Because the victims die before any pair is tested, the hero is not hurt by them in that tick. One swing, one strike.
- Art: `render/factories/player-knife.ts`, torso anim `knife` (4 frames: wind-up, slash, hit, recover). The smear is drawn after the outline pass. The renderer shows the knife while `knifeMs > 0`, with priority over shoot, aim, run and idle; the gun is hidden during the swing.
- Sound: `audio/sfx.ts` `playKnife`, a band-passed noise sweep (1500 to 5000 Hz, 0.12 s). It does not trigger muzzle smoke.

### Prisoners and rewards

- `entities/prisoner.ts` (`type 'prisoner'`, 1 x 2): `tied` until touched, then `freed` (700 ms, cheering), then `running` left at 9 u/s. A running prisoner falls off ledges, is removed after 4 s or below the pit line.
- Touch frees a tied prisoner once, from either side, even while invincible: +300 points, `prisoner-freed` event, and a reward item. Bullets and grenades pass through prisoners; enemies ignore them.
- `rewards.ts`: `Reward` is `weapon`, `grenades` (count) or `points`. Grenades stop at `GRENADE_CAP` (20); the start value is `MAX_GRENADES` (10).
- A dropped item (`entities/reward-item.ts`) hops 2 units to the side the hero faces, lands on the prisoner's floor, and can't be taken for 400 ms (`armMs`). A weapon drop is a crate; grenade and points items are `type 'pickup'` with `reward` set.
- `StageConfig.prisoners` is set per stage. The HUD shows `PRISONERS freed/total` on the stage clear and victory screens.
- Render: `render/factories/prisoner-frames.ts` (tied 4, freed 3, run 6 frames) + `prisoner-mesh.ts`; `reward-frames.ts` + `reward-mesh.ts`. Band `RENDER_BAND.prisoner`.

### Touch Adapter

Left thumb: a floating analog stick (`ui/touch/FloatingStick.svelte`, maths in `ui/touch/stick.ts`). Its digital output drives `left`, `right`, `up` and `down`. The ring appears under the thumb and trails it past its radius. Down turns on past y -0.5, with the same hysteresis as up. Its hit zone is the left 45 % below the HUD, outside the button layer.

Right thumb: round SHOOT, JUMP and GRENADE buttons. One pointer listener on that layer tracks every finger by `pointerId`, and finds the button under each finger with `elementFromPoint`. A finger can slide between the three buttons. Pressing a button sets its `ActionMap` flag, and a per-action hold count keeps it set while any finger still holds it. The stick uses the same hold counts.

Layout, landscape (the phone is rotated by CSS in touch portrait, so this layout always applies):

```
 left thumb                         right thumb
 [stick zone, floating ring]        [GRENADE] [JUMP] [SHOOT]
                                               (SHOOT is largest, in the corner)
```

Release rules: `left`, `right`, `up` and `shoot` clear when their last finger lifts. `jump` and `grenade` are one-shot edges, so a release never clears them: the sim clears them after it reads them. A tap that starts and ends between two ticks still throws or jumps. The grenade button shows the ammo count and looks disabled at 0; a press at 0 does nothing.

Touch adapter writes the same `ActionMap` as keyboard — game core is unaware of the input source.

## Boss State Machine

Boss has HP with phase thresholds. Each phase changes attack pattern and cadence.

```typescript
interface BossPhase {
  hpThreshold: number      // enter phase when hp drops below this %
  attackPattern: 'slow' | 'spread' | 'rush'
  bulletCadenceMs: number
  movementSpeed: number
}

const PHASES: BossPhase[] = [
  { hpThreshold: 1.00, attackPattern: 'slow',   bulletCadenceMs: 2000, movementSpeed: 1 },
  { hpThreshold: 0.66, attackPattern: 'spread', bulletCadenceMs: 1200, movementSpeed: 2 },
  { hpThreshold: 0.33, attackPattern: 'rush',   bulletCadenceMs: 800,  movementSpeed: 3.5 },
]
```

Phase transition check runs each `update()` tick after HP is modified:

```typescript
const hpRatio = boss.hp / boss.hpMax
const newPhase = PHASES.findLast(p => hpRatio <= p.hpThreshold) ?? PHASES[0]
if (newPhase !== currentPhase) enterPhase(newPhase)
```

Boss death (hp ≤ 0) → triggers stage-clear (or victory for the last stage) via `World`. `systems/collision.ts` `killBoss` only kills the boss and emits `enemy-death` (kind `boss`). Points and stage clear for both the mid-boss and the final boss are decided once after the collision pass in `game.ts` when the tracked boss is gone.

**Boss arena:** on boss trigger the arena is `[min(bossSpawnX − 22, player.x), bossSpawnX + 22]` for the final boss (`ARENA_HALF`; the mid-boss arena uses the optional half width `MID_ARENA_HALF` 17). The camera follows the player inside the arena. If the arena is narrower than the view, the camera centres. The player and the boss cannot leave the arena; the boss stops its velocity at the edge. The boss enters from just off screen, never in view. Outside the fight the player stays in `[cameraMinX, cameraMaxX − w]`.

### Mid-bosses

- `mid-bosses.ts`: `celeng` (CELENG, 240 hp, attacks `charge`, `mortar`) and `bajaj` (BAJAJ, 320 hp, attacks `charge`, `burst`); `MID_BOSS_POINTS = 2000`. Both use a 2.6 × 2.0 hitbox and `type: 'boss'`. A stage's `MidBossSpawn.hp` overrides the kind's hp: stage 3 uses `celeng` with 360 hp.
- `entities/mid-boss.ts` `createMidBoss(x, y, kind, hp?)`: the optional hp sets both `hp` and `hpMax`; missing uses the kind's hp.
- `entities/mid-boss.ts` (`createMidBoss(x, y, kind)`, optional hints `midBoss`, `attack`, `midState`): `approach` 1000 to 1800 ms moving 3 u/s to a 7-unit gap (dead zone ±0.5; after 1800 ms it attacks from any distance), then `windup` 700 ms (`telegraph`, facing frozen), `attack`, then `recover` 800 ms, and the next attack of the list. `phase` is 1 above half hp and 2 at or below for the damaged look; it never emits `boss-phase`. With no live hero it stands still and does not attack.
- `charge`: 10 u/s in the frozen facing direction for at most 1100 ms, stopping early at the arena wall. Body contact uses the existing `player|boss` collision.
- `mortar` (celeng): spawns two `grenade-enemy` with `throwVelocity` at the hero's feet and 3.5 units further in facing (clamped inside the arena), emits `enemy-throw` once.
- `burst` (bajaj): three horizontal `bullet-enemy` at 1.5 above the feet, 180 ms apart, speed 10. A crouched hero (height 1.2) is safe.
- `game.ts`: at `cameraX >= stage.midBoss.triggerX` it creates the arena (`MID_ARENA_HALF` 17), removes live regular enemies whose hitbox is fully outside the arena quietly (`alive = false`, no points, no event), spawns the mid-boss just off screen with its own width, sets the HUD name and emits `mid-boss-start`. While it lives, regular spawning is paused and the final boss trigger waits. On defeat: arena cleared, HUD bar cleared, `MID_BOSS_POINTS`, `mid-boss-defeat`, no stage clear. Pit death keeps the arena; restart/next stage resets all mid-boss state.
- Hero grenades (`entities/grenade.ts`): the fuse only sets `detonate`; `systems/collision.ts` `resolvePlayerGrenades` emits `explosion` kind `grenade` and kills regular enemies / hurts or kills a boss once within splash radius 3 (50 damage to a boss), with points through `killEnemy` and the same `killBoss` path.
- Render: `render/factories/mid-boss-frames.ts` + `mid-boss-mesh.ts`; baked per stage in `render/prewarm.ts`.
- Stage order lives in `stages/index.ts` (`STAGES = [stage1, stage2, stage3]`). Clearing stage 2 starts stage 3 and keeps lives and score; clearing stage 3 shows victory.

### Flying boss (stage 3: CAPUNG)

- Boss kinds (`bosses.ts`): `TANK_BOSS_KINDS` (`komodo`, `truk`, `kumbang`) drive the tank art; `FLYING_BOSS_KINDS` is `['capung']`; `BOSS_KINDS` is both lists and `isFlyingBoss(kind)` tells them apart. `bossPhaseFor(hp, hpMax)` in `systems/boss-ai.ts` is the shared 66 % / 33 % phase rule (phase 1 above 66 %, 2 at or below 66 %, 3 at or below 33 %) used by both the tank boss AI and CAPUNG.
- `entities/flying-boss.ts` `createFlyingBoss(x, y, hp)`: `type: 'boss'`, `bossKind: 'capung'`, hitbox 5 x 2, hovers at y = 7 with a ±0.25 bob and never descends while alive (a jumping hero cannot touch it). It does not attack without a live hero.
- States use `midState`/`attack`/`stateMs`/`telegraph`/`facingRight`/`muzzleFlash` hints. `approach` flies toward a station above the hero with ±3 sway at 4 u/s (9 u/s while any part is outside `world.camera.x ± halfView`), clamped to the arena. It can start `windup` only after 900 ms and only while `isOnScreen`, or at 1800 ms on screen even away from the station. `windup` is 700 ms (`telegraph`, x still). `attack` runs the chosen pattern. `recover` is 900 ms almost still, then `approach` again. `attack` values are the union `FlyingBossAttack` (`aim`, `bombs`, `rain`); `MidBossAttack` is unchanged.
- Pattern order by phase, with a change taking effect at the next attack: phase 1 `aim`; phase 2 `bombs`, `aim`; phase 3 `rain`, `bombs`, `aim`.
- `aim` (all phases): at the end of the wind-up it locks the hero's centre (x and hitbox centre y). The chin gun fires 3 `bullet-enemy` 150 ms apart at 11 u/s toward that locked point (0.4 x 0.4, 80 ms muzzle flash). A moving hero is missed.
- `bombs` (phases 2 and 3): flies at 9 u/s toward the hero and past him (if the hero is directly below, toward the side with more arena room), dropping up to 5 `grenade-enemy` with `vx: 0, vy: 0, landY: 1` — the first at once, then one every 6.5 units — and emits `enemy-throw` per bomb. It stops at 5 bombs, the arena wall, or the view edge, then recovers. With the 1.6 blast radius the gap midway between two bombs is safe.
- `rain` (phase 3 only): two waves 1400 ms apart. Each wave spawns vertical `bullet-enemy` at y = 12.5 (`vx: 0, vy: -8`, 0.4 x 0.15) every 1.4 units across hero centre ±9 clamped to the arena, except a gap 4 units wide. The gap centre is 3.5 units from the hero centre at spawn, alternating sides per wave; it must lie in the hero's walk range (`arena walls + ARENA_WALL_MARGIN`), so if one side has no room the other is used. The hero (8 u/s) can always reach the gap in time. The wind-up art shows tail flares glowing.
- Only shots that go up reach CAPUNG: grenades and level shots pass below it. It starts a warning only with its whole body in view, and drops the warning if it leaves the view.
- Every final boss trigger (all stages) quietly removes regular enemies outside the arena, and every final boss defeat removes live enemy shots.
- `game.ts`: at the stage boss trigger (`isFlyingBoss`) it creates the arena, quietly removes regular enemies outside it, spawns CAPUNG with its own width (5) and the stage `bossSpawnY` 7, sets the HUD name and bar, and emits `boss-phase` on phase changes (music and shake). Defeat uses the same post-collision path: 5000 points and stage clear/victory once.
- Art and death: `render/factories/capung-frames.ts` (104 x 56 frames: 4-frame rotor loop, distinct aim/bombs/rain wind-ups, attacks, recover, hit, damage variants `D`/`DD` for phase 2 smoke and dents and phase 3 fire and cracked eye) + `capung-mesh.ts` (rotor blur, nose-down tilt when moving, hit flash never hides a wind-up). Death lasts `CAPUNG_DIE_MS` 2200 ms: rotors stop, it spins down from its height to y = 1 with smoke/fire, crashes at `CAPUNG_CRASH_MS` 1650 ms with a second `boss` FX burst and shake through the renderer, and blinks out. `explodeAtStart` fires the first burst. Prewarm bakes it in the stage 3 task. The victory overlay waits 2.4 s (`+page.svelte`), so the fall plays first; stage clear keeps 1.3 s.

## Heroes and Bosses

- Heroes (`src/lib/game/heroes.ts`) play the same. The player entity has an optional `hero` hint; the renderer draws it with `createPlayerMesh(hero)`. Core code never imports three or svelte.
- Bosses: `StageConfig.bosses` lists the kinds for a stage. `pickBossKind(kinds, random)` picks one at stage start. The boss entity has an optional `bossKind` hint. Stage 1 picks from the tank bosses `komodo`/`kumbang`, stage 2 has `truk`, and stage 3 has the flying boss `capung` (`BOSS_NAMES`: KOMODO, TRUK, KUMBANG, CAPUNG).
- Hero storage: `readStoredHero` / `writeStoredHero` on `localStorage['tembakMan:hero']`. A missing, throwing or unknown value reads as the default (`caping`).
- Selection screen: `HeroSelect.svelte` (the `select` screen). Its rules are in `CLAUDE.md`.

## Drivable tank (KURA)

- `entities/vehicle.ts` (pure): KURA, the armoured turtle tank. `createVehicle(x, y)` gives `type: 'vehicle'`, hitbox `VEHICLE_W` 3.6 × `VEHICLE_H` 2.2, `VEHICLE_HP` 8, `VEHICLE_SHELLS` 12, plus `occupied`, `facingRight`, `muzzleFlash`, `aimUp`, `onGround` and weapon cooldowns. Empty, it is static, takes no damage and blocks nothing: bullets, blasts and enemies pass it.
- The hero stays the only actor. `PlayerEntity.vehicle` holds the driven tank (or null). While driven the player entity takes the tank hitbox, position, facing and physics; the vehicle only copies the player. Enemies, bosses, camera, arena clamp and pit logic keep using the player.
- `systems/driving.ts` (pure, no runtime import of `player.ts`): `tryBoard`, `updateDriving`, `leaveVehicle`, `hurtVehicle`, `syncVehicle`.
- Get in: the hero is on the ground, overlaps an empty live tank, and `up` is newly pressed (rising edge tracked per player; holding `up` while running past does not board). The hero takes the tank hitbox and facing; crouch, knife swing and aim are cleared. Emits `vehicle-enter`. Hero weapon, ammo and grenades are untouched and return on exit.
- Get out: `up` held plus a `jump` press while the tank is on the ground. That press does not jump the tank. The hero gets w 1, `STAND_H` 2, x at the tank centre, y at the tank top, `vy` 10, `onGround` false and 800 ms invincibility (never shortening a longer timer). The tank stays where it is with its hp and shells; re-entry needs a release and a fresh `up` press. Emits `vehicle-exit`.
- Drive: speed 7, jump force 10, gravity 30; `down` does nothing, no crouch and no knife. Shoot is an unlimited hull machine gun: 120 ms cooldown, damage 5, speed 26, `machinegun` look, muzzle at the front edge at y + 0.8 (0.4 × 0.15 hitbox); with `up` it fires straight up from the turret top (`VEHICLE_UP_MUZZLE_Y` 3.3, 0.2 × 0.5). Grenade is the cannon: 1200 ms cooldown, uses 1 shell, speed 18, `rocket` look, 0.9 × 0.35 hitbox along the flight, `blast` radius 3 / damage 40, from the turtle mouth at y + 1.4; straight up (0.35 × 0.9) with `up`. With 0 shells nothing happens. Both emit the existing `shoot` event (`weapon: 'machinegun'` / `'rocket'`).
- Exit protection (800 ms) works at most once per `EXIT_GUARD_MS` (5 s). A pit fall destroys the tank with an explosion.
- Damage: `systems/collision.ts` `hurtPlayer` stays the one place where a hit costs something. While driving it respects `invincible`; otherwise the vehicle loses 1 hp, no knockback, no life lost, no `player-hit`, hero invincible 800 ms and `vehicle-hit`. At 0 hp the tank dies, emits `explosion` (centre of the tank, kind `boss`) and `vehicle-destroyed`, and ejects the hero with 2000 ms invincibility and no life lost.
- Crushing: `ENEMIES[type].crushable` is true for soldier, shield soldier and thrower. A driven tank kills them on contact with their normal points and `enemy-death` event, even while invincible and through the shield. Turret and drone are not crushable; contact costs 1 armour through the normal path. Boss contact costs armour through the normal path.
- Interactions: prisoners are freed as usual; grenade and points rewards are taken as usual; weapon crates and weapon drops are ignored while driving.
- `game.ts`: `StageConfig.vehicles` creates tanks in `initStage` (stage 2 has one at x 157, y 1). After collisions, the pit check and the hero clamp, `syncVehicle` copies the player to the tank; the clamp uses the tank width. A pit death while driving destroys the tank too and respawns the hero on foot. The tank may enter the final boss arena and fights there; stage clear and stage change leave no stuck state, and stage 3 starts on foot. `state.svelte.ts` exposes `vehicle: { hp, hpMax, shells } | null`, written only on change.
- HUD: while driving, the left panel shows a `KURA` armour bar (`role="meter"`, aria-label "Tank armour"), the weapon shows the machine gun with infinity, and the grenade counter and touch button show shells with `Cannon, N left`, red/disabled at 0. `+page.svelte` shakes 0.2/100 ms on `vehicle-hit` and 0.8/400 ms on `vehicle-destroyed`, and adds the keyboard get-in/out line to the help list.
- Art: `render/factories/vehicle-frames.ts` (pure) + `vehicle-mesh.ts`. 104 × 64 frames at 16 px per unit, hitbox body fills x 23..81, y 28..63; head/cannon, shell dome and hatch extend past it. Layers: rolling dark treads with visible wheels, cream hull with gold trim/rivets and front MG port, jade shell turret with a clear faceted hexagon plate pattern, bright rim light, open hatch and raised lid, turtle head/cannon with brow and open beak (forward or straight up with recoil and mouth flash). Empty shows a bobbing gold up-arrow; damage looks at hp ≤ 5 (cracks/scorch) and hp ≤ 2 (broken plate, flame and smoke flicker). White hit flash uses hit variants through hp; driven tank blinks lightly while invincible. The hero mesh is drawn behind the tank, raised to the hatch, clipped at the hatch line, forced to the idle pose with no flash/gun/knife, and casts no shadow. All three heroes work. Bands: `vehicle` (empty, behind hero) and `vehicleFront` (driven, in front of hero); `render-bands.ts` renumbered so bands do not overlap. Wide shadow scale 2.8. Prewarm bakes it in the stage 2 tasks.
- Sound (`audio/sfx.ts`, same DI pattern): `vehicle-enter` short engine-start, `vehicle-exit` hatch clank, `vehicle-hit` metal clunk; `vehicle-destroyed` relies on the `explosion` event.

## Score & Lives

### Scoring

| Event | Points |
|-------|--------|
| Kill enemy-soldier | 100 |
| Kill enemy-turret | 200 |
| Kill enemy-drone | 150 |
| Boss damage hit | 50 |
| Mid-boss defeated | 2000 |
| Boss defeated | 5000 |
| Stage clear bonus | 1000 × lives remaining |

### Lives

- Player starts with 3 lives
- On hit: invincibility frames (1.5s), then if lives reach 0 → game-over
- A pit fall during a boss fight respawns at `arena.left + ARENA_WALL_MARGIN`; the boss stays and the arena remains

### High Score (localStorage)

```typescript
const LS_KEY = 'tembakMan:hiScore'
const LEGACY_LS_KEY = 'metalSlugPwa:hiScore'  // pre-rename key; read once, never deleted

function loadHiScore(): number {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw !== null) return parseHiScore(raw)
    const legacy = localStorage.getItem(LEGACY_LS_KEY)
    const score = parseHiScore(legacy)
    if (legacy !== null && score > 0) localStorage.setItem(LS_KEY, String(score))  // migrate
    return score
  } catch {
    return 0  // private browsing / storage blocked
  }
}

// Digits only; missing or invalid text counts as no score
function parseHiScore(raw: string | null): number {
  return raw !== null && /^\d+$/.test(raw.trim()) ? parseInt(raw, 10) : 0
}

function saveHiScore(score: number): void {
  try {
    localStorage.setItem(LS_KEY, String(score))
  } catch {
    // ignore — game continues without persistence
  }
}
```

Hi-score is loaded at page mount and saved on game-over and victory. Never blocks gameplay if storage is unavailable.

## Required Tests (see 07-testing-tdd.md)

- `overlaps()` correct for all four non-overlapping edge cases and overlapping center
- Collision pairs: player+enemy triggers life loss; bullet-player+enemy triggers entity death
- Grenade splash hits targets within radius, misses targets outside
- Terrain resolution: player lands on platform, vy zeroed
- Action map edge semantics: `jump` true for exactly 1 tick after keydown
- Keyboard adapter: keydown sets flag, keyup clears flag
- Boss phase transitions at correct HP thresholds
- Boss death triggers stage-clear hook
- `loadHiScore` returns 0 when storage empty; returns saved value after `saveHiScore`
- `saveHiScore` does not throw when localStorage unavailable (mocked to throw)

### Grenadier (enemy thrower)
- `entities/thrower.ts` (pure): `createThrower(x, y)`, 0.8 x 1.8, hp 1, stands still, faces the hero (frozen during the wind-up). Alert when the hero is within `THROW_RANGE` 15 (horizontal). The first wind-up starts at least `FIRST_THROW_MS` 900 after the hero comes in range; throws follow every `CYCLE_MS` 2600 (throw to throw, no drift). Each wind-up lasts `WINDUP_MS` 600 with `telegraph` true. A wind-up waits while the hero is out of range or dead. `throwVelocity(from, to)` gives the launch velocity for `THROW_FLIGHT_MS` 1100 under `ENEMY_GRENADE_GRAVITY` 20.
- Target: the centre of the hero's feet at the moment of the throw. It is not updated afterwards.
- `entities/enemy-grenade.ts` (`grenade-enemy`): 0.4 square, flies through platforms, uses a trapezoid step (exact for constant gravity). It detonates when it falls to `landY` (the target height) or after 1.2 s, whichever is first. It emits `explosion` (kind `grenade`) and sets `detonate` for one tick.
- `systems/collision.ts` `resolveEnemyBlasts` runs after the knife strike: the grenade dies, and the hero loses a life when `distanceToHitbox` from the blast centre is within `ENEMY_BLAST_RADIUS` 1.6. Enemies, the boss, prisoners and crates are never hurt. Player bullets do not touch the grenade.
- Points: 200 (see `enemies.ts`). Ground enemy: the knife reaches it. Event `enemy-throw` plays the grenade-throw sound.
- Art: `render/factories/thrower-frames.ts` (idle, windup, throw, die, hit; 80 x 52, beret, satchel, no rifle), `thrower-mesh.ts`; `enemy-grenade-mesh.ts` (12 px, dark red, blinking light).
