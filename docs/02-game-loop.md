# Game Loop

## Fixed-Timestep with Variable Render

The simulation runs at a fixed 60 Hz tick rate regardless of display frame rate. The renderer interpolates between simulation steps using an `alpha` value for smooth visuals at any frame rate.

```
requestAnimationFrame fires
  elapsed = now - lastTime
  clamp elapsed to 250ms max   ← spiral-of-death guard
  accumulator += elapsed

  while accumulator >= FIXED_DT (16.67ms):
    update(FIXED_DT)            ← simulation step
    accumulator -= FIXED_DT

  alpha = accumulator / FIXED_DT
  render(alpha)                 ← interpolated draw
```

**Why fixed timestep:** collision detection and entity velocities behave consistently regardless of frame rate. A player bullet travels the same distance per simulated second on a 30 Hz phone as on a 120 Hz desktop.

**Render time:** rendering still gets the real elapsed frame time. `game.ts` passes `frameMs` (elapsed ms clamped to 0..50; 0 on the first frame and on the first frame after resume) as the 4th argument of `onRender`, and `+page.svelte` passes it to `renderer.renderFrame(..., frameMs)`. Animation, FX, shake and snow therefore run at one real-time speed on 60 Hz, 120 Hz and slower screens. The simulation tick keeps its fixed 16 ms step.

**Spiral-of-death guard:** if the tab loses focus and resumes after several seconds, `elapsed` would be huge and cause thousands of update ticks in one frame. Clamping elapsed to 250ms prevents this at the cost of one brief "slow" frame.

## Loop Lifecycle

```typescript
// Conceptual — not implementation code
let rafId: number
let lastTime: number

function start() {
  lastTime = performance.now()
  rafId = requestAnimationFrame(tick)
}

function tick(now: number) {
  // accumulate + update + render
  rafId = requestAnimationFrame(tick)
}

function stop() {
  cancelAnimationFrame(rafId)
}
```

**SvelteKit integration:** `+page.svelte` calls `start()` in `onMount` and `stop()` in `onDestroy`. The loop function lives entirely in `loop.ts` (game core) — it receives no Svelte arguments.

**Pause on tab blur:** listen to `document.addEventListener('visibilitychange')`. When `document.hidden === true`, stop accumulating time (reset `lastTime` on resume). This prevents accumulated time from causing a burst of ticks when the player returns.

## Game State Machine

The loop only runs the simulation when in the `playing` state. The state machine drives which Svelte screen component is visible.

```
         start()
            │
            ▼
         [menu]
            │  player presses Start
            ▼
        [select]  ──── Back ───► [menu]
            │  player chooses a hero
            ▼
        [playing]  ──── player dies (lives=0) ───► [game-over] ──► [playing] or [select]
            │                                           ▲
            │  boss defeated (stage 1 or 2)             │
            ▼                                           │
      [stage-clear]                                     │
            │  auto-advance after 3s                    │
            ▼                                           │
        [playing]  ──── player dies (lives=0) ──────────┘
            │
            │  boss defeated (stage 3, the last)
            ▼
        [victory]  ──► [playing] or [select]
```

State transitions emit an event that `loop.ts` processes — the loop pauses simulation for non-playing states and resumes on transition to `playing`.

On transition **into** `playing` from `select` (or a restart):
- Initialize stage config (stage 1)
- Spawn player at stage start position
- Reset score, lives = 3
- Start camera at stage origin

On transition **into** `playing` from `stage-clear`:
- Advance stage index
- Load the next stage's config
- Carry score and lives forward
- Reset entities and spawn the player at the stage start

A pit fall does not reset the stage. The hero loses one life and respawns on the ground just before that pit (`systems/respawn.ts`), or at `arena.left + ARENA_WALL_MARGIN` during a boss fight, invincible for 2000 ms.

Stage clear runs a countdown (`STAGE_CLEAR_MS`, 3.2 s) inside `gameLoop`. It drops by at most 250 ms per frame, and the next stage starts when it reaches 0. No timer is used, so `stop()` or a pause stops the countdown.

## Pause

`GameInstance.pause()` and `resume()` (`game.ts`):
- `pause()` works only for a started run on the `playing` or `stage-clear` loop screen. It releases held keys and clears the jump and grenade edges, then sets `gameState.paused`.
- While paused, `gameLoop` only schedules the next frame. No `tick`, no `onRender`, so entities, FX and the countdown all freeze.
- `resume()` clears held keys and edges again, calls `loop.onResume()`, resets `lastTime`, and clears the pause. The first frame after resume counts no elapsed time.
- The screen stays `playing` during a pause, so the page does not reset the scene or restart the music.
- `stop()` clears the pause and schedules no frame.

## Runes Store Bridge

`state.svelte.ts` exports a `$state` object the Svelte HUD reads reactively.

```typescript
// state.svelte.ts — shape only
export const gameState = $state({
  screen: 'menu' as Screen,   // 'menu' | 'select' | 'playing' | 'stage-clear' | 'game-over' | 'victory'
  score: 0,
  hiScore: 0,
  lives: 3,
  stageIndex: 0,
  bossHp: 0,
  bossHpMax: 0,
})
```

**Update discipline:** game core updates `gameState.*` only when the value changes — not on every `update()` tick. The pattern:

```typescript
// CORRECT — only when score increases
if (newScore !== gameState.score) gameState.score = newScore

// WRONG — per-frame mutation triggers per-frame Svelte reconciliation
gameState.score = currentScore  // inside update() every tick
```

The HUD subscribes reactively to `gameState` fields. Because Svelte 5 runes are fine-grained, only the changed property triggers a HUD re-render.

## Required Tests (see 07-testing-tdd.md)

- Accumulator ticks correct number of `update()` calls for given elapsed time
- Spiral-of-death: elapsed > 250ms clamped, update called at most 15 times
- State machine: all transitions fire correct entry/exit hooks
- State machine: simulation does not run in `menu`, `stage-clear`, `game-over`, `victory` states
- `visibilitychange` pause: `lastTime` reset on resume, no time accumulated during hidden
