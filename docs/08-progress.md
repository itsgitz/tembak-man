# TembakMan — Build Progress

## How to Run Locally

```bash
bun install        # first time only
bun run dev        # dev server at http://localhost:5173
bun run build      # production build → build/
bun run preview    # serve production build at http://localhost:4173
bun test           # run game-core unit tests
```

> **Node version note:** `bun run dev` and `bun run build` work on any Node version.
> `@sveltejs/adapter-vercel` requires Node ≤22 locally — we use `adapter-static` for now.
> Before Vercel deploy, swap back per `docs/06-pwa-deploy.md`.

---

## Implementation Status

### Phase 0 — Scaffold ✅
| Item | Status |
|------|--------|
| Feature branch `feat/mvp-scaffold` | ✅ |
| `package.json` (bun scripts, all deps) | ✅ |
| `vite.config.ts` (sveltekit + SvelteKitPWA) | ✅ |
| `svelte.config.js` (adapter-static) | ✅ |
| `tsconfig.json` (extends `.svelte-kit/tsconfig.json`) | ✅ |
| `src/app.html`, `src/app.d.ts` | ✅ |
| Stub `+page.svelte`, `+layout.svelte`, `+page.ts` | ✅ |
| `.gitignore` updated (.svelte-kit, build, .vercel) | ✅ |

### Phase 1 — Foundation ✅
| Item | Status |
|------|--------|
| `src/lib/game/types.ts` — Entity, World, ActionMap, Screen | ✅ |
| `src/lib/game/state.svelte.ts` — runes store bridge | ✅ |
| `src/lib/game/loop.ts` + `loop.test.ts` | ✅ 11 tests |

### Phase 2 — Systems ✅
| Item | Tests | Status |
|------|-------|--------|
| `systems/collision.ts` — overlaps, pairs, terrain, splash | 15 | ✅ |
| `systems/input.ts` — ActionMap, KeyboardAdapter, edge | 11 | ✅ |
| `systems/scoring.ts` — points, lives, hi-score localStorage | 13 | ✅ |
| `systems/boss-ai.ts` — 3-phase state machine | 7 | ✅ |
| `systems/spawning.ts` — camera-gated spawn trigger | 4 | ✅ |

### Phase 3 — Entities + Stages ✅
| Item | Status |
|------|--------|
| `entities/player.ts` — move/jump/shoot/grenade/invincibility | ✅ |
| `entities/enemies.ts` — soldier, turret, drone | ✅ |
| `entities/boss.ts` — 3-phase + slow/spread/rush bullets | ✅ |
| `entities/bullet.ts` — trajectory + off-screen cull | ✅ |
| `entities/grenade.ts` — arc, bounce, fuse, splash kill | ✅ |
| `stages/types.ts` — StageConfig interface | ✅ |
| `stages/validate.ts` + test — 5 invariants | ✅ |
| `stages/stage-1.ts` — Jungle Outpost (200u, HP=300) | ✅ |
| `stages/stage-2.ts` — Industrial Fortress (250u, pit, HP=500) | ✅ |

**Total game-core tests: 88 pass / 0 fail**

### Phase 4 — Render Layer ✅
| Item | Status |
|------|--------|
| `render/scene.ts` — WebGLRenderer, OrthographicCamera, lighting | ✅ |
| `render/camera.ts` — follow + look-ahead + boss lock | ✅ |
| `render/factories/player-mesh.ts` | ✅ |
| `render/factories/enemy-meshes.ts` — soldier, turret, drone | ✅ |
| `render/factories/boss-mesh.ts` — phase tints | ✅ |
| `render/factories/terrain-mesh.ts` — ground, platforms, bg | ✅ |
| `render/factories/fx-mesh.ts` — pooled FX shards + bullets | ✅ |
| `render/renderer.ts` — entity→mesh lifecycle, interpolated render | ✅ |

### Phase 5 — UI + PWA ✅
| Item | Status |
|------|--------|
| `src/lib/game/game.ts` — main orchestrator | ✅ |
| `+page.svelte` — canvas, HUD, overlays, touch buttons | ✅ |
| `+layout.svelte` — PWA update banner | ✅ |
| `+page.ts` — `prerender=true`, `ssr=false` | ✅ |
| `vercel.json` — no-cache headers for sw.js + manifest | ✅ |
| `static/icons/` — 128/192/512px placeholder PNGs | ✅ |
| `scripts/gen-icons.ts` — PNG generator script | ✅ |

### Phase 6 — Verify ✅
| Check | Result |
|-------|--------|
| `bun test` | ✅ 108/108 pass |
| `bun run build` | ✅ succeeds |
| PWA manifest + sw.js generated | ✅ |
| Preview HTTP 200 on HTML/manifest/icons/sw.js | ✅ |

---

## Fixed Issues

| Issue | Root Cause | Fix |
|-------|-----------|-----|
| Browser crash: `TypeError: Cannot read properties of null (reading 'r')` at `onDestroy` | `@sveltejs/vite-plugin-svelte@4` peer-requires vite 5; project uses vite 6. Vite prebundled TWO copies of Svelte runtime — `onDestroy` from one copy read `component_context` (null) owned by the other | Bumped plugin to `^5.0.0` (vite 6 compatible). Verified: single `component_context` across all prebundled chunks |

### Phase 7 — Visual + Gameplay Milestone ✅

| Item | Status |
|------|--------|
| Core event bus (`events.ts`, `events.test.ts`) | ✅ |
| `World.emit` + optional Entity render-hint fields | ✅ |
| Boss HP fix — bullet/grenade decrement, not instant kill | ✅ |
| Boss spawn at camera trigger + end-gate | ✅ |
| Terrain entity factory + spawn in initStage | ✅ |
| One-way platform landing + `onGround` fix | ✅ |
| Pit death check + respawn | ✅ |
| Terrain meshes rendered (ground + platforms) | ✅ |
| Articulated player mesh (hip/shoulder pivots, walk cycle, facing flip, jump tuck, invincibility blink, muzzle flash) | ✅ |
| Animated soldier (marching legs), turret (barrel recoil), drone (spinning rotors, engine pulse, banking) | ✅ |
| Boss animated (tread scroll, cannon recoil, phase emissive pulse) | ✅ |
| FX fixed: multi-shard burst, `transparent:true`, flash quad, gravity on shards | ✅ |
| Explosions now actually fire on enemy/boss death (was dead code) | ✅ |
| Emissive bullets rotated to travel direction | ✅ |
| Parallax background (mountains + building silhouettes, sky gradient) | ✅ |
| Lighting overhaul: hemisphere fill + cool ambient + warm key | ✅ |
| Procedural WebAudio SFX (shoot, grenade, explosion, jump, hit, enemy-death, boss-phase, stage-clear, game-over) | ✅ |
| Mute toggle in HUD (persisted to localStorage) | ✅ |

### Phase 8 — Milestone 3: Pop-in Fix + Game Feel + Audio + Visual Fidelity ✅

| Item | Status |
|------|--------|
| **Bugfix:** enemy pop-in — spawn trigger now fires at camera right edge + margin (`spawn.x <= cameraX + halfView + margin`) | ✅ |
| Real camera halfView passed from scene to game core (`GameInstance.setHalfView`, `scene.getHalfWidth()`, updates on resize) | ✅ |
| Stage spawn x positions re-tuned (early spawns were inside initial view) | ✅ |
| Turret aims at player (`aimAngle` render hint, barrel pivot rotation + aimed recoil) | ✅ |
| Attack telegraphs — turret dome / drone engine / boss pulse before firing (`telegraph` hint, 400ms wind-up) | ✅ |
| Soldier alert state — holds fire until player within 12u (`alert` hint) | ✅ |
| Hit-stop — `systems/hitstop.ts`, 3-tick freeze on enemy death (orchestrator-level, loop determinism untouched) | ✅ |
| Knockback + i-frames on player hit (collision.ts wires invincibility, was dead code before) | ✅ |
| Camera shake (`renderer.shake`) on explosion / player-hit / boss-phase | ✅ |
| Red damage flash overlay on player-hit | ✅ |
| Enemy death animation — 180ms fall/spin before shard burst (renderer dying queue) | ✅ |
| Procedural chiptune music — `audio/music.ts` lookahead sequencer, per-stage themes, boss intensity variant | ✅ |
| Audio polish — music/sfx gain split, ±3% pitch detune on rapid SFX, stereo panning by entity x | ✅ |
| Blob shadows under all characters (pooled, scale/fade with height) | ✅ |
| Explosion variety per kind — soldier/turret/drone(cyan)/boss(multi-burst)/grenade presets | ✅ |
| Themed terrain textures — procedural CanvasTexture dirt (jungle) / metal panels (industrial), platform edge highlight | ✅ |
| Background depth — drifting cloud layer (z=-15) + theme foreground silhouettes (grass/girders, parallax >1) | ✅ |
| Muzzle smoke puffs + bullet tracer trails | ✅ |
| Render-layer leak fixes — deepDispose on mesh removal, terrain texture cleanup, drained dying queue | ✅ |

**Total game-core tests at Milestone 3: 133 pass / 0 fail (now 263, see Phase 9; +5 render-band tests in the render-order fix)**

### Phase 9 — Milestone 4: Pixel-art pipeline ✅

- Sprites are built as pixel buffers in code and baked to atlases (`render/pixel/`). Frame builders are pure (`*-frames.ts`). Three wrappers are `*-mesh.ts`. See `CLAUDE.md` › Pixel-art pipeline.
- `PX_PER_UNIT` moved to `pixel/pix.ts` (re-exported from `sprite.ts`), so the title art no longer pulls three.
- Fixed: camera shake used remaining ms as its scale (offsets of ±75 units blanked whole frames during explosions, boss phases and pit deaths). Now normalised by total duration.
- Fixed: subtitle overlapped the baked "PWA" line on the title (moved to 38%).
- Fixed: key hints hidden on coarse pointers (touch). Their CSS was overridden by the later `display: flex` rule, so the rule now sits after it.
- Verified in headless Chromium (software GL) at 1280x720, 390x844 and 844x390: title, stage start, running, jump, shoot (muzzle flash at barrel tip), soldier alert/firing/dying, platform, turret from both sides, drone, grenade flight and blast, boss phase 1, game over.
- Memory: each page load creates 102 GL objects, once. After 8 grenades the count is stable (353 across two idle windows). No per-frame creation was seen.
- Not verified: stage clear, stage 2 start and stage 2 pit (the boss did not die in the scripted run), boss phase 3 and boss dying (same cause), shadow under the feet (too faint to confirm in crops).

### Aim up (vertical shooting)

- Hold ArrowUp / W (touch: push the stick up) to fire straight up. Drones at altitude 6 to 8 are now reachable from the ground.
- Space jumps. ArrowUp and W no longer jump.
- Single-letter keys match in any case. Held keys release on window blur.
- Fixed: player bullets now honour spawn `w`/`h` (horizontal shots keep their old 0.4 × 0.15 hitbox).
- Fixed: bullets above the top of the view are culled (`VIEW_TOP`).
- Not changed: a player bullet still kills a drone in one hit (the drone's hp of 2 does not apply to player shots).

### Game-core fixes (grenade ammo, boss arena, bullet cull)

- Player bullets outside the view are culled, so late-stage bullets stay visible.
- Grenades are limited to 10 per life, refilled on stage start, respawn and life loss.
- Boss fight uses a bounded arena (±17 around the boss spawn) instead of a fixed camera point.
- Spawn manager and camera clamp read the current `halfView` (rotation/resize safe).
- `releaseAll()` added; `prewarmTasks` added for first-START lag.
- `bun test`: 321 pass.

### Phase 10 — Mobile UI and round-2 fixes

- Touch portrait is forced to landscape by CSS rotation of `.root` (container units inside). START and TRY AGAIN request fullscreen and a landscape lock on touch, best effort.
- Touch buttons use pointer events with per-finger tracking. Fixed: a release cleared the one-shot `jump`/`grenade` edges, so a fast tap could be lost.
- Fixed: a grenade that killed the boss did not clear the stage (no stage clear, no boss score). `game.ts` now awards the boss kill once, whichever path made it.
- Fixed: a touch hold open at stage clear or game over left a stale hold count, so the next press on the next stage did nothing. Holds now reset on every screen change.
- START cost, `startGame()` synchronous time, with 4x CPU throttle: right after load 415 ms (before) → 218 ms (after); after 3 s 21 ms → 16 ms. At 6x: 591 ms → 241 ms; after 3 s 25 ms → 34 ms. The remainder is the player sprite bake, which the first frame needs.
- End-to-end on real stage data (scratch copy: lives only): run and fire to the boss, live bullets equal visible bullet meshes at every sample; fast taps on JUMP and GRENADE work; boss kill, stage clear, stage 2 with 10 grenades; game over and TRY AGAIN by touch; portrait/landscape change in the boss fight keeps the hero in view.
- Fixed: the end gate cleared the stage even while the boss was alive. It now opens only when the boss is dead.
- Fixed: at the arena walls the hero was cut by the screen edge. The hero now keeps a 3-unit margin from each wall (the sprite is centred on its hitbox) (`ARENA_WALL_MARGIN`).
- Changed: `ARENA_HALF` 17 → 22. With 17 the arena (34 units) was barely wider than the 844x390 view (32.4 units), so the camera hardly moved. The arena is now 44 units wide and the camera travels about 8.5 units in landscape. This is a design change: set `ARENA_HALF` back to 17 to restore the old arena.

### Touch layout B: floating stick

- Left, right and AIM buttons replaced by a floating analog stick (`ui/touch/`). Digital output: left, right, up; dead zone 0.22, hysteresis 0.08.
- SHOOT, JUMP and GRENADE are round, in the prototype B positions. The stick zone is outside the button layer and sits below the HUD.
- `resetTouch()` cancels the stick. The same finger does not resume until it lifts and touches again.
- Fixed: the hero torso and muzzle flash vanished on shots after about half a second of running (`RUN_BOB` index not wrapped, NaN position).
- `bun test`: 346 pass.

### Offline play and update banner (PWA fix)

- Bug: nothing registered `sw.js`, so the game did not work offline. Fixed: `+layout.svelte` registers it by hand in production builds, after `load`.
- Update banner: shows when a new worker waits while an old one controls the page (at load, or found later). Hidden while playing. Update sends `SKIP_WAITING`, then one reload in the tapped tab (3 s fallback). Later hides it for the page session. Turned like the game root in touch portrait.
- Update check on becoming visible, at most once per 10 minutes.
- Pure rules in `src/lib/pwa/updates.ts` with `updates.test.ts` (9 tests).
- Manifest and meta description again say "works offline". Display is `fullscreen`.
- Verified (headless Chromium, static server): first visit registers, offline reload of `/` and `/?x=1` plays, update flow with a real old build, visibility-path banner, dev mode has no registration, banner shots at 844x390, 390x844 rotated, 568x320, 1280x720.
- `bun test`: 355 pass.

### Phase 11 — Heroes, bosses and selection

- Three heroes (CAPING, KURIR, PENDEKAR) with the same gameplay. Title START opens a hero choice screen (`HeroSelect.svelte`). Choices: tap or click, or A/D, arrows, Enter, Space, Z. Escape goes back. The last used hero is stored in `tembakMan:hero`.
- Game over and victory: TRY AGAIN keeps the hero; CHANGE HERO opens the choice screen. The update banner is hidden on the choice screen.
- Bosses per stage: stage 1 picks komodo or kumbang at random, stage 2 is truk. `StageConfig.bosses` is validated non-empty. The boss bar shows the boss name.
- Flame bases in phase 3 of komodo and kumbang now sit on the body surface (`surfaceAt` in `tank-space.ts`).
- Prewarm: the stored hero, the other heroes and every boss sheet bake in idle slots. The chosen hero is baked on START.
- Tests: 455 pass (`bun test`, was 355). New: hero storage, `pickBossKind` with an injected random, one boss kind per stage, empty-list rejection, hero and boss render hints.
- Verified in headless Chromium on a production build (`vite preview`): selection at 568x320, 667x375, 844x390, 932x430 and rotated 390x844; keyboard and touch start for all three heroes; reload keeps the hero; TRY AGAIN and CHANGE HERO after a real game over; 30 to 35 s runs per hero with shooting, aim-up, jumping and walking, 0 page errors; offline reload plays.
- Bake times at 4x CPU throttle: first hero sheet 300 ms, komodo 248 ms, kumbang 134 ms, truk 115 ms, each in its own idle slot. A chosen hero that is already baked costs about 1 ms on START.
- Not measured: no-jump and no-shot on the START key (by code path only); the update banner under a real update; a full frame-by-frame walk of every hero animation.

### Ticket #4 — Pause

- Pause button in the HUD (44 px, beside mute), P or Escape to pause and continue, pause overlay with CONTINUE and RESTART.
- Paused: nothing moves, no timer advances, no frame is drawn, all audio is suspended. A hidden tab pauses and never resumes by itself.
- Continue clears held keys and edges. Stage-clear countdown is frame-based, so it freezes too.
- Tests: `src/lib/game/pause.test.ts` (8), audio pause/resume (3), pause icon (1).

### Ticket #6 — Machine gun pickup

- Weapon crate (wooden ammo box, teal band, brass belt) in stage 1 at x 38 and x 140. Touch to take the machine gun.
- Machine gun: 80 ms cooldown, 6 damage, 100 rounds from a crate (200 at most). Pistol is unchanged and comes back at 0 rounds or after a lost life.
- HUD: weapon icon and rounds on the stage row (infinity sign for the pistol). SHOOT shows the rounds on touch. Red at 20 or fewer.
- Tests: `weapons.test.ts`, `entities/player-weapons.test.ts`, `systems/pickup-collision.test.ts`, `stages/pickups.test.ts`, `weapon-pickup.test.ts`, `render/factories/crate-mesh.test.ts`, weapon sounds in `audio/sfx.test.ts`.

### Ticket #7 — Shotgun and rocket launcher

- Shotgun: five pellets, range 9. Rocket: contact explosion, radius 3, damage 60 (`systems/blast.ts`).
- Each weapon has its own bullet, muzzle flash, crate, HUD icon and sound. Stage 2 has crates.

### Ticket #8 — Prisoners

- Touch a tied prisoner: 300 points and a reward drop (weapon, 5 grenades or points). The grenade cap is 20.
- Stage clear and victory show the number of prisoners freed.
- Fixed: the saved high score counted every kill as 100 points. It now equals the score on screen.

### Ticket #9 — Crouch

- Hold down (stick, arrow or S) on the ground: hitbox 1.2 high, no run, muzzle at 0.5. Soldiers now shoot at 1.5, over a crouched hero. The last boss phase shoots low, so the hero must jump.

### Ticket #10 — Knife

- Shoot uses the knife on a soldier or turret within 1.8 units in front: no ammo, double points. It also works while crouched (`crouchKnife`).

### Ticket #11 — Shield soldier

- Walks to the hero behind a riot shield that stops plain bullets from the front. Warns 0.6 s, bashes, then the shield is down for 0.9 s. Knife, grenade, rocket and shots from behind kill him at any time. 300 points.
- `enemies.ts` is now the one list of regular enemies, and `hurtPlayer` the one place where a hit costs a life.

### Ticket #12 — Grenadier

- Stands on a platform, winds up for 0.6 s and lobs a red grenade at the place where the hero stands. The blast hurts only the hero. 200 points.
- `validate.ts` checks that a spawn with a height stands on a surface, and that a shield soldier's walk range is on one ground segment.

### Ticket #5 — Vibration

- `ui/haptics.ts`: hero hit, explosion and boss defeat vibrate the phone, with priorities and a rate limit. On/off on the pause screen, saved.

### Ticket #13 — Mid-bosses

- Stage 1 Celeng (charge, mortar), stage 2 Bajaj (charge, burst). Arena of 34 units, 2000 points, no stage clear. Regular spawns moved out of the arenas.
- Boss points and stage clear are decided in one place in `game.ts`, whatever killed the boss. Fixed: a grenade kill of a regular enemy gave no points.

### Ticket #14 — Stage 3, Snow Summit

- Night snow base: own sky, scenery, terrain, falling snow and music. 280 units, two pits, every enemy type, a 360 hp Celeng, then a random final boss (600 hp) until the flying boss exists. Victory follows stage 3.
- `stages/index.ts` holds the stage list. Regular enemies no longer attack from outside the view, and a hit no longer cuts a jump short.

### Ticket #15 — CAPUNG, the flying boss

- A dragonfly gunship ends stage 3: aimed shots, a bombing run, and bullet rain with a gap. It falls, burns and crashes before the victory screen.
- A pit fall returns the hero to the ground just before the pit, with 2 s of protection.
- Render animations use the real frame time, so they no longer run twice as fast on 120 Hz screens.

### Ticket #16 — Drive a tank

- KURA, an armoured turtle tank, waits in stage 2 at x 157. Up gets in, up and jump gets out.
- 8 armour, 12 cannon shells, unlimited machine gun. It crushes soldiers and may enter the final boss fight. Destroyed, it throws the hero out with 2 s of protection.
- Tests: `vehicle-game.test.ts`, `render/factories/vehicle-frames.test.ts`.

## Known Gaps / Next Steps

| Item | Priority | Notes |
|------|----------|-------|
| Visual play-through (browser test) | High | Headless browsers unavailable in env — verify manually in browser |
| Swap to `adapter-vercel` for deploy | Low | Switch back before deploying; requires Node ≤22 locally OR Vercel CI handles it |
| Custom icons (non-placeholder) | Low | Replace solid-color PNGs with final pixel art |
| Power-ups / weapon variety | Low | Candidate for Milestone 4 (heavy MG, spread shot, health pickup) |

---

## Commit History

```
(pending) feat(milestone-3): pop-in fix, game feel, music, visual fidelity
4ed4b20 feat(milestone-2): visual upgrade, gameplay fixes, procedural audio
4391f17 feat(ui+pwa): Phase 5 - game orchestrator, HUD, PWA config, icons
a708465 feat(render): Phase 4 - Three.js render layer
c37361e feat(game-core): Phase 3 - entities, stages, validation (TDD)
6347d8c feat(game-core): Phase 1+2 - types, loop, and all game systems (TDD)
0992ecb chore(scaffold): initialize SvelteKit + Vite stack
```
