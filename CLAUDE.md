# TembakMan — Claude Code Instructions

## Runtime & Package Manager

Bun is the **package manager and test runner only**. Vite + SvelteKit own bundling, dev server, and HMR.

- `bun install` — install dependencies
- `bun run dev` — start SvelteKit dev server (delegates to `vite dev`)
- `bun run build` — production build (delegates to `vite build`)
- `bun run preview` — preview production build
- `bun test` — run unit tests (1011 tests, all pass)
- `bunx <package> <command>` — instead of npx

Do NOT use `Bun.serve()`, `Bun.build()`, HTML imports, or `bun --hot`. Those patterns are incompatible with SvelteKit.

## Tech Stack

- **UI:** Svelte 5 (runes), SvelteKit, `@sveltejs/adapter-vercel` (Node 22, region `sin1`)
- **Game core:** plain TypeScript — no Svelte/Three.js imports (keeps it `bun test`-able)
- **Renderer:** Three.js, orthographic camera, pixel-art sprites (procedural pixel buffers baked to atlases, see Milestone 4)
- **PWA:** `@vite-pwa/sveltekit` (Workbox precache)
- **Repo:** https://github.com/itsgitz/tembak-man
- **Deploy:** Vercel (https://tembak-man.lkscc.my.id)

## Project State (as of Milestone 4)

All core gameplay implemented and working. 1011 tests pass (bun test).

### Weapons and pickups
- `src/lib/game/weapons.ts` (pure): `WEAPONS` data (`pistol` GUN, `machinegun` MACHINE GUN), `giveWeapon` (same id adds ammo up to `maxAmmo`; other id replaces), `spendAmmo` (1 per trigger pull; last round returns the pistol), `resetWeapon`. A new weapon is one `WEAPONS` entry; hero logic does not change. `angles` gives one bullet per entry.
- Player: `weapon`, `ammo`; `onLifeLost(player)` refills grenades and resets the weapon (used by both player-hit branches of `collision.ts`). A pit death respawns a new player, so it is pistol too.
- Crate: `entities/pickup.ts` (`type 'pickup'`, static, 1.4 x 1.2). Touching it gives the weapon, kills the crate and emits `pickup`. Works while invincible. `StageConfig.pickups` (stage 1: x 38, 104, 134 ground/platform, rocket x 146 on the platform; stages 2 and 3: see docs/05); `validate.ts` checks the crate lies in the stage, before the boss, on a ground or platform top.
- Weapons: `shotgun` (5 pellets, `range` 9) and `rocket` (`blast` radius 3, damage 60, contact explosion; `systems/blast.ts`). `WeaponDef.bulletSize` sets the hitbox along the flight.
- Enemies: `src/lib/game/enemies.ts` is the one list of regular enemy types (points, ground or air, death burst). Collision, knife, blast, grenade, scoring and the renderer read it. `hurtPlayer` in `collision.ts` is the one place where the hero loses a life to a hit.
- Knife (`systems/knife.ts`): Shoot swings it at the ground enemies of `enemies.ts` in reach, no ammo, 2x points. `processCollisions` resolves the strike first (`resolveKnifeStrike`). Art: `render/factories/player-knife.ts`, torso anims `knife` and `crouchKnife`.
- Grenadier (`entities/thrower.ts`, `entities/enemy-grenade.ts`): a 'thrower' enemy that telegraphs a 0.6 s wind-up and lobs a dark red grenade at the hero's feet. `resolveEnemyBlasts` in `collision.ts` is the only place it hurts the hero; its blast never hurts other enemies.
- Bullets carry `damage`, `weapon`, `range`, `blast`. The boss takes `bullet.damage ?? BULLET_DAMAGE`. Each weapon has its own bullet look and pool in `BULLET_LOOK` (`fx-mesh.ts`), its own muzzle flash in `FLASH_LOOK` (`player-frames.ts`), its own crate in `buildCrateFrames(weapon)`, and its own icon and shoot sound.
- `gameState.weapon` / `ammo` (`setWeapon`) feed the HUD. Render: `render/factories/crate-mesh.ts` + `crate-frames.ts`.
- Prisoners: `entities/prisoner.ts` (tied → freed → running, pure), `entities/reward-item.ts` (drops that hop and arm for 400 ms), `rewards.ts` (`Reward`, `GRENADE_CAP`). Touch frees a tied prisoner once: 300 points, `prisoner-freed`, a reward drop. `StageConfig.prisoners` (each stage has at least three); `validate.ts` checks them. `gameState.prisonersFreed` / `prisonersTotal` feed the stage clear and victory overlays. Render: `factories/prisoner-frames.ts` + `prisoner-mesh.ts`, `reward-frames.ts` + `reward-mesh.ts`; band `RENDER_BAND.prisoner`.

### Drivable tank (KURA)

- Stage 2 has one empty tank (`entities/vehicle.ts`, `VEHICLE_NAME` KURA; 3.6 x 2.2, 8 hp, 12 shells) at x 157, y 1 via `StageConfig.vehicles`.
- `systems/driving.ts`: `tryBoard`, `updateDriving`, `leaveVehicle`, `hurtVehicle`, `syncVehicle`. The player entity takes the tank hitbox while driving; the vehicle copies the player (`PlayerEntity.vehicle`). `up` rising edge on the ground boards; `up` + `jump` on the ground exits (800 ms invincibility, never shortens a longer timer). Hero weapon/ammo/grenades stay untouched.
- Drive 7, jump 10, gravity 30; no crouch or knife. Shoot = unlimited machine gun (120 ms, damage 5, speed 26, weapon `machinegun`, muzzle front edge y+0.8; up from turret top `VEHICLE_UP_MUZZLE_Y` 3.3). Grenade = cannon (1200 ms, 1 shell, speed 18, weapon `rocket`, 0.9 x 0.35 hitbox, blast radius 3 / damage 40, mouth y+1.4; straight up with `up`). Both emit `shoot`.
- Getting out protects the hero for 800 ms at most once per `EXIT_GUARD_MS` (5 s), so hopping in and out is not a shield.
- `hurtPlayer` still owns damage: driving costs 1 tank hp, 800 ms invincibility, `vehicle-hit`; no knockback/life/`player-hit`. At 0 hp: `explosion` kind `boss`, `vehicle-destroyed`, eject with 2000 ms invincibility, no life lost, weapon kept. `ENEMIES[type].crushable` (soldier, shield, thrower) dies on contact with normal points even while invincible; turret/drone/boss contact costs 1 armour normally. Weapon crates/drops are ignored while driving; prisoners and grenade/points rewards work.
- `game.ts` syncs the tank after collisions, pit check and clamp (clamp uses the tank width). Pit death destroys the tank too and respawns on foot. Stage clear/change leaves no stuck state; stage 3 starts on foot. `state.svelte.ts` has `vehicle: { hp, hpMax, shells } | null`, written only on change.
- HUD (`src/routes/+page.svelte`): KURA armour meter, machine gun + infinity, shell icon/count (`Cannon, N left`) in counter and touch button, keyboard help line. Events: `vehicle-hit` shake 0.2/100 ms; `vehicle-destroyed` 0.8/400 ms. Sounds in `audio/sfx.ts`: engine start, hatch clank, metal clunk.
- Art: `render/factories/vehicle-frames.ts` (pure, 104 x 64) + `vehicle-mesh.ts`: jade hex shell turret, cream/gold riveted hull, dark rolling treads with wheels, turtle head/cannon (forward or up, recoil, mouth flash), open hatch + gold up-arrow, damage at hp <= 5 / <= 2, hit variants, invincible blink. Renderer draws the hero mesh behind a driven tank, raised to the hatch and clipped at the hatch line with the idle pose forced and no shadow. Bands `vehicle` (empty) and `vehicleFront` (driven) in `render-bands.ts`. Prewarm bakes it in stage 2.

### Heroes, bosses, selection

- Three heroes (`src/lib/game/heroes.ts`: `caping`, `kurir`, `pendekar`), same gameplay. `createGame(canvas, onRender, { hero, random })`. The player entity carries the `hero` render hint; the renderer calls `createPlayerMesh(hero)`. The HUD lives icon is `heroFaceIcon(hero)`.
- Last used hero: `localStorage['tembakMan:hero']` via `readStoredHero` / `writeStoredHero`. A throwing store is ignored.
- Pause: P or Escape (keyboard, playing and stage-clear only), the HUD pause button (`aria-label` "Pause game", beside mute), and a hidden tab. The overlay (`role="dialog"`) offers CONTINUE (focused) and RESTART. A `runId` `$state` counter makes RESTART rerun the run effect; the music and theme effects must not read `paused`. The pause controls also act on touch `pointerup` (`onTap`), because phones send `click` for the first finger only.
- Selection: `src/lib/ui/HeroSelect.svelte`, the `select` screen. START (or a tap on the title, on touch) opens it. Choices within 350 ms of opening are ignored. A/D or arrows move, Enter/Space/Z start, Escape goes back. Game over and victory offer TRY AGAIN (same hero) and CHANGE HERO.
- Bosses: `StageConfig.bosses` (non-empty, checked in `validate.ts`). `bosses.ts` splits `TANK_BOSS_KINDS` (`komodo`, `truk`, `kumbang`, tank art), `FLYING_BOSS_KINDS` (`capung`), `BOSS_KINDS` (both), `isFlyingBoss(kind)`, `BOSS_NAMES` (CAPUNG). Stage 1: `komodo`, `kumbang`. Stage 2: `truk`. Stage 3: `capung` (`bossSpawnY` 7, `bossHp` 600). `pickBossKind(kinds, random)` picks one at stage start. The boss entity carries the `bossKind` hint; `createBossMesh(kind)` draws tanks and `createCapungMesh()` draws CAPUNG. `bossPhaseFor(hp, hpMax)` in `systems/boss-ai.ts` is the shared 66 % / 33 % phase rule.
- Mid-bosses: `mid-bosses.ts` (`celeng` 240 hp; `bajaj` 320 hp; `MID_BOSS_POINTS` 2000; `MidBossSpawn.hp` optional override). Stage 1 celeng (`triggerX` 109, `spawnX` 114, arena 97..131); stage 2 bajaj (`triggerX` 129, `spawnX` 134, arena 117..151); stage 3 celeng (`triggerX` 125, `spawnX` 130, arena 113..147, hp 360). `entities/mid-boss.ts` keeps `type: 'boss'` and adds `midBoss`, `attack`, `midState` hints. States: approach (1000 to 1800 ms, gap 7), windup (700 ms, `telegraph`), attack, recover (800 ms). Celeng attacks `charge` then `mortar`; bajaj `charge` then `burst`. `game.ts` builds the `MID_ARENA_HALF` 17 arena, pauses spawns, removes regular enemies outside the arena quietly, emits `mid-boss-start`; defeat emits `mid-boss-defeat`, gives 2000 points and clears the arena, never stage clear. `collision.ts` `killBoss` only kills + emits `enemy-death`; points and stage clear are resolved once after the collision pass in `game.ts`. Art: `mid-boss-frames.ts` + `mid-boss-mesh.ts` (baked in prewarm per stage).
- Prewarm (`render/prewarm.ts`): the stored hero first, then stage 1 with its bosses, the other heroes, stage 2 with its boss, and stage 3 terrain/scenery, in idle slots. The chosen hero is baked on START.
- New files: `src/lib/game/heroes.ts`, `src/lib/game/bosses.ts`, `src/lib/game/render/factories/heroes/`, `src/lib/game/render/factories/bosses/`, `src/lib/ui/HeroSelect.svelte`.
- Stage 3 and snow art: `src/lib/game/stages/stage-3.ts` (Snow Summit, 280u), `stages/index.ts` (`STAGES`), snow terrain in `render/factories/terrain-frames.ts`, snow scenery in `scenery-snow.ts` (night sky, two falling-snow layers with `driftPerMs`/`fallPerMs` in `scenery-layers.ts` and `background-mesh.ts`), and `'snow'` normal/boss patterns in `audio/music.ts`. The `+page.svelte` theme effect reads `STAGES[stageIndex].theme`. Stage 3 final boss CAPUNG: `entities/flying-boss.ts` (5 x 2 hitbox, hovers at y 7 ±0.25, phases 1/2/3 choose attacks: phase 1 `aim`, phase 2 `bombs`, `aim`, phase 3 `rain`, `bombs`, `aim`; attack union `FlyingBossAttack` on `Entity.attack`; numbers exported as named constants), art `render/factories/capung-frames.ts` + `capung-mesh.ts` (104 x 56, damage variants `D`/`DD`; death 2200 ms, crash at 1650 ms with renderer ground burst + shake; prewarmed in stage 3 task). Victory overlay waits 2.4 s; stage clear stays 1.3 s. `ARENA_WALL_MARGIN` lives in `systems/arena.ts` and is shared by game and rain gap rules.
- Title art: `src/lib/ui/title-art.ts` bakes the title key art once (`getTitleArt`). `scripts/app-icon.ts` makes the PWA icons (a Caping bust on a sun). Both are approved: do not edit them without sign-off.

### What exists

**Game core (`src/lib/game/`)**
- `types.ts` — `Entity`, `World` (with `emit`), `ActionMap`, `Screen`; optional render-hint fields on Entity: `onGround?`, `facingRight?`, `muzzleFlash?`, `phase?`, `invincible?`, `terrainKind?`, `aimAngle?`, `telegraph?`, `alert?`
- `events.ts` — pure `GameEvent` union + `createEventBus()`; `explosion`/`enemy-death` carry optional `kind?: ExplosionKind` (`soldier|turret|drone|boss|grenade`)
- `loop.ts` — fixed-timestep 60 Hz game loop with state machine (NEVER add freeze logic here — hit-stop lives in orchestrator)
- `state.svelte.ts` — thin Svelte 5 runes bridge for HUD values (score, lives, bossHp, screen, stageIndex, paused). `paused` is a flag, not a Screen: the screen stays `playing` so the page effects do not reset the run
- `entities/player.ts` — physics, shoot (emits `shoot` event, sets `muzzleFlash`), aim-up shot (`actions.up` held: vertical bullet from the raised muzzle, sets `aimUp`), grenade (uses one of `grenades`, start and refill `MAX_GRENADES = 10`, rewards raise it to `GRENADE_CAP = 20`; at 0 no throw), jump (emits `jump`), crouch (`actions.down` held, really on the ground (see `endVy`): hitbox `CROUCH_H` 1.2, no run, muzzle `CROUCH_MUZZLE_Y`, down wins over up), invincibility timer; exports `PIT_DEATH_Y = -5`, `MAX_GRENADES`, `AIM_UP_MUZZLE_DX`, `AIM_UP_MUZZLE_Y`, `STAND_H`, `CROUCH_H`, `CROUCH_MUZZLE_Y`
- `entities/enemies.ts` — soldier (advances at 3 u/s within 26, stops at 6.5 gap + 2.4 per spawn slot, 2-unit resume band, leash 14 both ways, ground clamp with 0.3 margin, faces hero, `alert` within 12u, first shot 700 ms then 2000 ms; optional advance bounds/null from game.ts keep arenas unchanged), turret (aims: sets `aimAngle` per frame; `telegraph` wind-up before fire), drone (hover + strafe, `telegraph`); exports `TELEGRAPH_MS = 400`
- `entities/boss.ts` — 3-phase AI tank; `hp`/`hpMax`; fire patterns slow/spread/rush; `telegraph` wind-up before each pattern
- `entities/ids.ts` — `nextEntityId()`: the one source of entity ids. The renderer keys meshes by id, so never add another counter
- `entities/bullet.ts` — linear trajectory, off-screen cull (|x| > 500 or y out of band)
- `systems/view-cull.ts` — `fightInset(halfView)=max(3, halfView/3)`, `fightRightEdge(cameraX, halfView, arenaActive)` (screen edge in an arena, inset otherwise), `inFightZone`; `isOnScreen` (soldier, turret, drone and thrower attack only when wholly inside the fight zone); `isWhollyOnScreen` limits hero grenades; `isBulletOutOfView` / `cullBulletsOutOfView`: sideways player bullets culled at the left screen edge, and when moving right with |vx|>=|vy| at the fight edge, `fade` 1→0 over last 1.5u, enemy bullets past `±(halfView+16)`; keeps the 40-mesh bullet pool from running dry
- `entities/grenade.ts` — arc/bounce/fuse/splash; emits `explosion` with `kind:'grenade'`; `GRENADE_DAMAGE = 50` vs boss
- `entities/terrain.ts` — `createGround(GroundSegment)` / `createPlatform(Platform)` → static `TerrainEntity` with `terrainKind`
- `systems/collision.ts` — `overlaps`, `resolveTerrainLanding` (one-way platforms), `processCollisions`; player hits apply knockback (`KNOCKBACK_VX=8`, `KNOCKBACK_VY=5`; a faster climb is kept) + i-frames (`INVINCIBILITY_DURATION=1500`), damage skipped while `invincible`; `enemy-death` events carry `kind`
- `systems/hitstop.ts` — `createHitStop()`: `freeze(n)` / `tick(): boolean`; wired in game.ts onUpdate (early return on frozen tick, render still runs); freeze(3) on `enemy-death` via bus self-subscription
- `systems/input.ts` — `ActionMap`, `KeyboardAdapter`, `consumeEdges`
- `systems/scoring.ts` — points, lives, hi-score localStorage; `SCORE_TABLE`: soldier 100, turret 200, drone 150, boss 5000
- `systems/boss-ai.ts` — 3-phase (HP thresholds 66%/33%), cadence + speed + pattern per phase
- `systems/spawning.ts` — spawn trigger fires when `spawn.x <= cameraX + halfView + margin` (enemy enters just off right screen edge); `createSpawnManager(spawns, { onSpawn, halfView, margin })`; `halfView` is a number or a getter read each update (rotation/resize); margin default 0 = legacy center-crossing
- `systems/arena.ts` — `ARENA_HALF = 22`, `ARENA_WALL_MARGIN = 3`, `createArena(bossSpawnX, playerX)`, `clampCameraCentre(target, halfView, min, max)` (centres when the range is narrower than the view), `clampX`, `bossSpawnInArena`, `BOSS_W`; `systems/respawn.ts` — `pitRespawnX`, `RESPAWN_INVINCIBILITY_MS = 2000`
- `entities/flying-boss.ts` — CAPUNG: approach/windup/attack/recover, `aim` 3 bullets at 150 ms / 11 u/s, `bombs` up to 5 every 6.5 u at 9 u/s, `rain` 2 waves 1400 ms apart at y 12.5, vy -8, columns 1.4 u, gap 4 u, 3.5 off hero, alternating; never fires off screen; always clamped to arena
- `stages/types.ts` — `StageConfig` has required `theme: 'jungle' | 'industrial' | 'snow'` (`StageTheme`)
- `stages/stage-1.ts` — Jungle Outpost, 200u, theme jungle, first spawn x:50 (must be > initial right edge ~35.5)
- `stages/stage-2.ts` — Industrial Fortress, 250u, theme industrial, pit gap 100..115
- `stages/stage-3.ts` — Snow Summit, 280u, theme snow, pits 70..76 and 176..192 (second crossed via platform 181..187), mid-boss celeng 360 hp, boss hp 600; `stages/index.ts` exports `STAGES = [stage1, stage2, stage3]`
- `audio/sfx.ts` — `createAudioEngine(contextFactory?)` — DI'd AudioContext; gain topology: master(0.3) → sfxGain + musicGain(0.55); ±3% pitch detune on rapid SFX; `StereoPannerNode` per positioned event (pan = (x−cameraX)/18, needs `setCameraX` called per frame); engine API: `setCameraX`, `startMusic(theme)`, `setMusicIntensity('normal'|'boss')`, `stopMusic`
- `audio/music.ts` — `createMusicPlayer(ctx, musicGain)` — chiptune lookahead sequencer (25ms interval, 0.1s schedule-ahead, catch-up clamp for backgrounded tabs); 16-step patterns per theme × intensity; `tick()` exposed for tests

**Render layer (`src/lib/game/render/`)**
- `scene.ts` — `SceneContext`: WebGLRenderer + OrthographicCamera (frustum height 15 units, bottom at y=-2, centre `CAMERA_CENTRE_Y = 5.5`) + lights; `getHalfWidth()` exposes real half-width (halfH × aspect, updates on resize) — game core needs it via `GameInstance.setHalfView`
- `renderer.ts` — `MeshEntry` animate/parts/local; `shake(intensity, ms)` (transient camera offset, never written back); `setStageTheme(theme)` (terrain textures + background foreground); dying queue: EXPLODABLE entities get 180ms fall/spin death anim then `fxPool.explode(kind)` (page no longer triggers FX on `enemy-death` — renderer owns it); blob shadows acquired/placed per SHADOWED entity; `deepDispose` frees geometry+material+texture on mesh removal; `triggerMuzzleSmoke(x, y)`
- `factories/types.ts` — `AnimState` includes `aimAngle?`, `telegraph?`, `alert?`
- `factories/player-mesh.ts` — hip/shoulder pivots, walk cycle (`local.walkT`), facing flip, jump tuck, invincibility blink, horizontal and aim-up muzzle flash quads (aim-up torso anims `aimIdle/aimRun/aimShoot/aimJump` share the torso sheet)
- `factories/enemy-meshes.ts` — soldier (marching hips), turret (barrel rotates to `aimAngle`, recoil along aim, dome emissive pulse on `telegraph`), drone (rotors, banking, engines flash rapid on `telegraph`)
- `factories/boss-mesh.ts` — tread scroll, cannon recoil, phase emissive pulse
- `factories/fx-mesh.ts` — explosion presets per `FXKind` (boss = 4 staggered bursts via internal queue; drone = cyan sparks); `puff(x,y)` muzzle smoke; bullet pool meshes carry parented tracer trail quad (inherits rotation)
- `factories/shadow-mesh.ts` — `createShadowPool(scene, size)`: pooled dark ellipses, `place(id, x, groundY, height)` shrinks/fades with height; ground top assumed y=1
- `factories/terrain-mesh.ts` — themed procedural CanvasTextures (jungle dirt / industrial metal panels, module-cached, cloned per mesh with repeat); platform top edge highlight strip; `createGroundMesh(seg, theme)`
- `factories/background-mesh.ts` — sky gradient, mountains (0.2), buildings (0.45), clouds z=-15 (0.1 + slow drift, needs `dt` in `update`), theme foreground silhouettes z=18 (grass/girders, effective parallax 1.3, toggled by `setTheme`)

**UI (`src/routes/+page.svelte`)**
- Bus wiring: `explosion` → triggerFX(kind) + shake; `shoot` → muzzle smoke; `player-hit` → shake + red damage flash overlay (`flashOpacity` $state, CSS transition decay); `boss-phase` → shake + music intensity
- `$effect` on screen/stageIndex: starts music + sets renderer stage theme when playing, stops music otherwise
- Render callback calls `audio.setCameraX(cameraX)` per frame
- `game.setHalfView(sceneCtx.getHalfWidth())` after create + on resize
- Mute toggle persisted to `localStorage['sfx-muted']`

**game.ts orchestrator**
- `halfView` field (default 10 for headless/tests; real value injected via `setHalfView`); used by camera clamp, initStage cameraX, spawn manager, bullet cull
- Boss arena: on boss trigger, `createArena` builds `[min(bossSpawnX-22, playerX), bossSpawnX+22]`; camera, player and boss are clamped to it while the boss is alive or the arena is set. Outside it the player is clamped to `[cameraMinX, cameraMaxX-w]`. The boss spawns at `bossSpawnInArena` (just off screen)
- `releaseAll()` releases held actions (call on rotation/visibility change); `setGrenades` syncs `gameState.grenades` each update
- `pause()` / `resume()`: pause works only on a started `playing` or `stage-clear` run; while paused `gameLoop` schedules frames and does nothing else. Stage clear uses a countdown (`STAGE_CLEAR_MS`), not a timer, so it freezes too. `AudioEngine.pause()` / `resume()` suspend and resume the AudioContext
- Render frame time: `onRender(entities, alpha, cameraX, frameMs)`; `frameMs` is elapsed ms clamped to 0..50, 0 on the first frame and first frame after resume. `+page.svelte` passes it to `renderer.renderFrame`
- `render/prewarm.ts` — `buildPrewarmTasks(hero)` (one idempotent task per idle slot), `prewarmStartCount`, `bakeHero`, `bakeBoss`: bakes unit sprite sheets, terrain textures and scenery for all three themes
- Hit-stop: `hitStop.tick()` early-return at top of onUpdate
- Boss spawned at `stage.bossTrigger.x` (camera-gated), end-gate spawned simultaneously
- Pit death check → kill + respawn or game over; `systems/respawn.ts` `pitRespawnX(ground, deathCx, heroW)` returns the ground just before the pit (`right - 4 - heroW`, min `x + 1`, else 5), arena keeps `arena.left + ARENA_WALL_MARGIN`; new hero is invincible for `RESPAWN_INVINCIBILITY_MS` 2000 ms, faces right at y = 1
- `GameInstance.subscribe(listener)` for bus wiring from outside

- Shield soldier (`enemy-shield`): `entities/shield-soldier.ts` (states, leash, turn delay), `systems/shield.ts` (`shieldBlocks`, direction rule), `render/factories/shield-soldier-frames.ts` + `shield-soldier-mesh.ts`; the `shield-hit` event drives the spark and clang.

## Key Constraints

- Game core (`src/lib/game/`) must never import from `svelte` or `three` — except `state.svelte.ts` (thin bridge) and `audio/sfx.ts` (presentation layer, WebAudio OK)
- Never mutate `$state` per frame inside the game loop — push to runes store on value change only
- All game assets are original and procedural (pixel buffers built in code) — no external sprites or GLTF files; all assets are original
- No audio files — all SFX synthesized via WebAudio oscillators/noise buffers

## Testing

Game-core logic lives in `src/lib/game/`. Test with `bun test`. Tests colocated (`*.test.ts` next to module).

```ts
import { test, expect } from "bun:test";
```

Three.js render layer and Svelte HUD are **not** unit-tested — verified visually.

When adding `makeWorld` in tests, include the `emit` field:
```ts
function makeWorld(entities: Entity[]): World {
  return {
    entities,
    actions: { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false },
    spawn: () => {},
    kill: (e) => { e.alive = false; },
    emit: () => {},
    camera: { x: 0 },
  };
}
```

## Pixel-art pipeline (Milestone 4)

- `render/pixel/pix.ts` — pure pixel buffer (`Pix`), `PX_PER_UNIT = 16`, shading ramps, no three. `sprite.ts` re-exports `PX_PER_UNIT`.
- `render/pixel/sprite.ts` — `bakeSheet(key, build)` packs anim frames into one cached atlas; `createSprite(sheet, opts)` makes a plane (own geometry + material, shared texture); `setFrame(anim, i)` edits UVs in place.
- `render/factories/*-frames.ts` — pure frame builders (no three, no DOM). They return `Record<anim, Pix[]>`. Unit-tested where useful (`boss-frames.test.ts`, `sprite-frames.test.ts`).
- `render/factories/*-mesh.ts` — thin three wrappers over the frame builders (player, soldier, turret, drone, boss, grenade, fx, gate).
- `scripts/sprite-sheet.ts` — contact sheet for a builder export. Usage: `bun scripts/sprite-sheet.ts <module path> <builder export name> <out.png> [scale=6]`.
- Death: a mesh factory sets `group.userData.die` (hook), `dieMs` (duration) and optionally `explodeAtStart`. The renderer plays the death, then fires the FX (unless `explodeAtStart`, which fires on death start).
- Hitboxes: entity `x` is the left edge and `y` the bottom of the hitbox. The mesh anchors bottom-centre to that origin.
- Boss spawn: `bossSpawnY: 1` (the ground top is y=1). Camera: see `scene.ts` above.
- Shake: `renderer.shake(intensity, ms)` decays linearly over its full duration. Fixed in Milestone 4 (it had used remaining ms as the scale, which threw the camera far off-screen).

## Animation Architecture

Mesh factories store animation data on `group.userData`:
```ts
group.userData.parts = { hipL, hipR, shoulder, muzzle, ... };  // AnimatedParts
group.userData.animate = animatePlayer;                          // AnimateFn
```

Renderer reads these into `MeshEntry.animate/parts/local` and calls:
```ts
entry.animate(entry.mesh, entry.parts, { vx, vy, grounded, facingRight, muzzleFlash, phase, tMs }, dt, entry.local);
```

Walk cycles use `local.walkT` (persistent per-mesh accumulator, not entity x-position).

Facing flip: `group.scale.x = facingRight ? 1 : -1` — mirrors the whole group.

## UI and touch (mobile)

- Forced landscape on touch phones (`(orientation: portrait) and (pointer: coarse)`): the whole `.root` turns 90 degrees clockwise by CSS (`translateX(100dvw) rotate(90deg)`, vw/vh fallbacks). Title, game, HUD, buttons and overlays stay landscape. When the viewport really is landscape, the rule switches off. Desktop windows are never rotated.
- Fullscreen and `screen.orientation.lock('landscape')` run on the START tap and again when a run starts (hero choice, TRY AGAIN), on touch only. Every rejection is caught; nothing waits for them. iPhone Safari has no lock.
- Inner CSS uses `cqw`/`cqh` and `@container game (...)`, because `.root` is `container-type: size` and rotation does not change its layout size. Do not add `vh`, `vw` or `orientation` media queries inside `.root`.
- Safe-area insets: `--sa-t/-r/-b/-l` on `.root`. In the rotated state they map: content left = physical top, content right = physical bottom, content top = physical right, content bottom = physical left.
- The canvas is sized from `.canvas-container` `clientWidth`/`clientHeight` by a `ResizeObserver`, which also updates `halfView`.
- Touch input: pointer events on the touch layer, one owner per `pointerId`, one hold count per action (`press`/`release`). Touch holds reset on any screen change, on orientation change, and when the tab is hidden. `jump` and `grenade` are edges and are never cleared on release.
- Left thumb: floating stick (`src/lib/ui/touch/FloatingStick.svelte`; pure maths and tests in `stick.ts` / `stick.test.ts`). The ring appears under the thumb and trails it past its radius. Digital output: left, right, up, down (dead zone 0.22, x 0.30, up and down 0.50, hysteresis 0.08, down only when |y| > |x|; up and down never both on). Its zone is the left 45 %, below the HUD, and sits outside the button layer. Output goes through the same hold counts. `resetTouch()` cancels it; the same finger does not resume until it lifts and touches again.
- Right thumb: round SHOOT (largest, corner), JUMP and GRENADE (45-degree arc) with `data-action`, using the delegated pointer code (slide between buttons). Controls are hidden for `pointer: fine`. JUMP uses `jumpIcon()` in `src/lib/ui/icons.ts`: a 15x15 dark pixel-map silhouette of a jumping person, drawn at scale 3 or 4; its accessible name stays "Jump".
- Vibration (`src/lib/ui/haptics.ts`, pure): patterns for hero hit `[70]`, explosion `[35]` and boss defeat `[90, 50, 90, 50, 180]`; priority boss > hit > explosion, explosions start at most every 250 ms, and lower or equal events are ignored while a pattern plays. `navigator.vibrate` is bound only when `canVibrate` is true (coarse pointer and a `vibrate` function). The pause dialog shows a saved `VIBRATION: ON/OFF` toggle (`tembakMan:vibration`, default on). A handled touch `pointerup` sets a 600 ms guard so the click that follows does not toggle twice.
- HUD: lives shows the hero face icon; the grenade counter (`X{n}`) sits under it and turns red at 0. The boss bar shrinks, and takes its own row under `@container game (max-width: 480px)`.
- Boss arena: the arena is `±ARENA_HALF` (22) around the boss spawn. The hero keeps `ARENA_WALL_MARGIN` (3) from each wall, so the view never cuts the hero. The end gate opens only when the boss is dead.
- Prewarm (`render/prewarm.ts`): the menu runs one task per idle slot. START runs only `prewarmStartCount` tasks (player, jungle ground and platform). The rest continue in idle slots, stage 1 before stage 2 before stage 3.

## PWA and offline

- `src/routes/+layout.svelte` registers `/sw.js` by hand in production only, after `load`. It shows the update banner when a new worker waits (`src/lib/pwa/updates.ts`). The banner stays hidden while playing.
- Offline is verified in headless Chromium (`/` and `/?x=1` with the network off). See `docs/06-pwa-deploy.md`.

## Online high scores

- Shared rules in `src/lib/scores/rules.ts`: name limits (3..8 ASCII letters), name block list, score caps derived from stage data, `parseSubmit`, and types. No svelte, three, node or `$env` imports.
- Server in `src/lib/server/scores/`: `store.ts` (plain parameterised Postgres SQL, rating/rank, send limits) and `handler.ts` (pure of `$env`, fake-store tests). `src/routes/api/scores/+server.ts` is the thin Vercel Node 22 route over `@neondatabase/serverless`. It uses `DATABASE_URL` from `$env/dynamic/private` and never logs the URL, IP or body. The server runs no DDL.
- Database: Neon Postgres. Table definitions in `src/lib/server/scores/schema.ts`; Drizzle migrations in `drizzle/` with config `drizzle.config.ts`. Scripts: `db:generate` (`drizzle-kit generate`), `db:check` (`drizzle-kit check`), `db:migrate` (`bun scripts/migrate.ts`). `vercel.json` runs `bun run build && bun run db:migrate`. Only `VERCEL_ENV === 'production'` applies migrations, or `MIGRATE=1` for a manual run. It uses only `DATABASE_URL_UNPOOLED` (direct connection), a session advisory lock and prints only a fixed message and SQLSTATE code. `schema.test.ts` fails when `schema.ts` changes without a new migration. See `docs/06-pwa-deploy.md`.
- Client: `src/lib/scores/client.ts` (8 s timeout, tagged results, stored name in `tembakMan:name`), `src/lib/ui/ScoreEntry.svelte` and `src/lib/ui/ScoreBoard.svelte`. The page uses local `panel` state, not a new `Screen`. The game never waits for the network.
- One `runKey` UUID per run makes a retry idempotent. Impossible scores are rejected on the server.
- Privacy: the server stores name, score, hero, stage, won flag, time and the random run key; `score_limits` stores a scrambled client key for about one hour for rate limits. No raw IP is stored or logged.
- Adapter: `@sveltejs/adapter-vercel` with `runtime: 'nodejs22.x'` and `regions: ['sin1']`; the PWA workbox denies `/api/` from the navigation fallback and does not cache the API.

## Docs

Full architecture, game systems, TDD strategy, and deploy guide: `docs/` directory. Read `docs/00-overview.md` first. Progress tracker: `docs/08-progress.md`.
