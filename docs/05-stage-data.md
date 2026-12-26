# Stage Data

## StageConfig Type

Stage configurations are TypeScript data files. The type lives in `src/lib/game/stages/types.ts`.

```typescript
interface StageConfig {
  id: number
  name: string
  theme: 'jungle' | 'industrial' | 'snow'  // terrain and scenery set
  bosses: BossKind[]          // non-empty; one is picked at random when the stage starts
  length: number              // total stage width in world units
  cameraMinX: number          // leftmost camera X (usually 0)
  cameraMaxX: number          // rightmost camera X (usually = length)

  ground: GroundSegment[]     // base terrain
  platforms: Platform[]       // elevated platforms

  background: BackgroundLayer[]

  spawns: SpawnEntry[]        // enemies spawned as player approaches
  pickups: PickupSpawn[]      // weapon crates; may be empty. { x, y, weapon } with y = top of the surface under it
  prisoners: PrisonerSpawn[]  // tied prisoners; at least three. { x, y, reward } with y = top of the surface under it
  vehicles?: VehicleSpawn[]   // drivable tanks; may be absent. { x, y } with y = top of the ground under it
  midBoss: MidBossSpawn       // mid-boss arena and spawn
  bossTrigger: BossTrigger    // when/where boss appears
  endGate: EndGate            // stage completion condition
}

interface GroundSegment {
  x: number       // start X
  width: number   // segment width
  y: number       // ground Y (top surface); usually 0
  height: number  // terrain thickness (visual); usually 2
}

interface Platform {
  x: number
  y: number       // top surface Y
  width: number
  height: number  // usually 1
}

interface BackgroundLayer {
  zDepth: number        // matches layer Z from rendering doc (0 = far, 5 = near)
  parallaxFactor: number  // 0.2 for far, 0.5 for near
  color: number         // hex color for procedural flat plane
  // Optional: tileWidth for repeating background segments
}

interface SpawnEntry {
  x: number               // camera-approach X that triggers spawn
  type: EnemyEntityType
  count: number           // how many to spawn
  formation: 'line' | 'spread' | 'staggered'
  // Optional overrides
  patrolRange?: number    // for soldiers — distance they walk before turning
  altitude?: number       // for drones — hover height above ground
}

interface MidBossSpawn {
  kind: MidBossKind       // 'celeng' | 'bajaj'
  triggerX: number        // camera X that triggers the mid-boss arena
  spawnX: number          // mid-boss spawn X; arena is [spawnX - 17, spawnX + 17]
  spawnY: number
  hp?: number             // optional hp override; missing uses the kind's hp in mid-bosses.ts
}

interface BossTrigger {
  x: number               // camera X that triggers boss spawn
  lockCamera: boolean     // always true for boss arenas
  bossSpawnX: number      // boss entity spawn X
  bossSpawnY: number
}

interface EndGate {
  x: number               // player must reach this X to clear stage
  type: 'reach' | 'boss-cleared'  // 'boss-cleared' = gate opens after boss dies
}
```

## Spawn-as-You-Go Logic

Spawns are triggered when the camera X position passes a spawn entry's `x` value. The spawning system (`systems/spawning.ts`) iterates pending spawns each `update()` tick:

```typescript
// spawning.ts — conceptual
for (const spawn of pendingSpawns) {
  if (world.camera.x >= spawn.x) {
    createEnemiesFromSpawn(spawn, world)
    pendingSpawns.delete(spawn)
  }
}
```

Already-triggered spawns are removed from the pending set. Spawns are initialized from stage config when the stage loads; reset on stage reload.

## Stage 1 — "Jungle Outpost" (Authoring Guide)

**Weapon crates:** stage 1: machine gun `{ x: 38, y: 1 }`, shotgun `{ x: 104, y: 1 }`, machine gun `{ x: 134, y: 4 }` and rocket `{ x: 146, y: 4 }` on the platform at x 130..150 (before the boss). Stage 2: machine gun `{ x: 48, y: 1 }`, rocket `{ x: 62, y: 5 }` on the platform at x 60..72, shotgun `{ x: 118, y: 1 }`, rocket `{ x: 172, y: 5 }` on the platform at x 170..178, machine gun `{ x: 192, y: 1 }`.

**Prisoners:** `{ x: 52, y: 5 }` on the platform at x 40..55 (machine gun), `{ x: 98, y: 1 }` (5 grenades), `{ x: 128, y: 1 }` (1000 points).


**Mid-boss:** `{ kind: 'celeng', triggerX: 109, spawnX: 114, spawnY: 1 }` — arena `[97, 131]`, 240 hp, attacks charge then mortar. Regular spawns are clear of the arena: the two-soldier spread is at x 60, the shield soldier at x 148 (walk range 138–159), a soldier at x 160.

**Bosses:** `['komodo', 'kumbang']`. One is picked at random per run, through the injected `random` in `createGame`.

**Setting:** jungle/tropical. Enemy mix: mostly soldiers, 1 turret mid-stage, drone patrol near boss.

**Layout sketch (200 world units):**

```
X:0─────30─────────70──────────120────────160─────────200
       S SS          T S S        D D S        [BOSS ARENA]
Ground: continuous flat at Y=0
Platforms at: x=40 (y=4, w=15), x=85 (y=5, w=10), x=130 (y=3, w=20)
```

| Spawn X | Type | Count | Notes |
|---------|------|-------|-------|
| 50 | soldier | 2 | line |
| 60 | soldier | 2 | spread |
| 70 | soldier | 1 |  |
| 78 | shield soldier | 1 | walk range 68–89 |
| 90 | turret | 1 |  |
| 90 | grenadier | 1 | on the platform top at y=6 |
| 140 | drone | 2 | altitude=6, staggered |
| 141 | grenadier | 1 | on the platform top at y=4 |
| 148 | shield soldier | 1 | walk range 138–159 |
| 155 | soldier | 1 |  |
| 160 | soldier | 1 |  |

- `bossTrigger.x = 165` — locks camera, spawns boss at x=175
- `endGate.x = 195`, `type = 'boss-cleared'`
- Boss HP: 300. Phase thresholds: P1 at 100%, P2 at 66%, P3 at 33%

## Stage 2 — "Industrial Fortress" (Authoring Guide)

**Mid-boss:** `{ kind: 'bajaj', triggerX: 129, spawnX: 134, spawnY: 1 }` — arena `[117, 151]`, 320 hp, attacks charge then burst. Regular spawns are clear of the arena: the two-soldier spread is at x 168, the two drones at x 156.

**Vehicle:** `{ x: 157, y: 1 }` — one empty KURA tank on the ground, before the boss and outside the mid-boss arena [117, 151].

**Bosses:** `['truk']`.

**Prisoners:** `{ x: 69, y: 5 }` on the platform at x 60..72 (rocket launcher), `{ x: 90, y: 1 }` (5 grenades), `{ x: 130, y: 1 }` (1000 points), `{ x: 182, y: 1 }` (5 grenades).

**Setting:** factory/industrial. Denser enemy mix, more turrets, more vertical platforms.

**Layout sketch (250 world units):**

```
X:0────40──────90──────────140────────190──────────250
      ST         D T SS       D D T S     SS         [BOSS ARENA]
Ground: flat Y=0, with a gap at x=100–115 (pit — player must jump across)
Platforms: x=60 (y=4,w=12), x=100 (over pit, y=3,w=10), x=145 (y=6,w=15), x=170 (y=4,w=8)
```

| Spawn X | Type | Count | Notes |
|---------|------|-------|-------|
| 55 | soldier | 2 | line |
| 75 | turret | 1 |  |
| 82 | shield soldier | 1 | walk range 72–93 |
| 95 | drone | 1 | altitude=8 |
| 110 | turret | 1 |  |
| 152 | grenadier | 1 | on the platform top at y=7 |
| 156 | drone | 2 | altitude=6, staggered |
| 165 | turret | 1 |  |
| 168 | soldier | 2 | spread |
| 175 | soldier | 1 |  |
| 176 | grenadier | 1 | on the platform top at y=5 |
| 187 | shield soldier | 1 | walk range 177–198 |
| 200 | soldier | 2 | spread |

- `bossTrigger.x = 210` — locks camera, spawns boss at x=220
- `endGate.x = 245`, `type = 'boss-cleared'`
- Boss HP: 500 (harder). Same 3-phase thresholds. Faster cadence across all phases.

## Stage 3 — "Snow Summit" (Authoring Guide)

**Theme and art:** `snow`, a military base high on a snowy mountain at night. Its own sky (stars, moon, aurora), scenery, terrain, falling snow and music. Ground is blue-white snow over frozen earth and blue ice; platforms are snow-covered timber beams.

**Weapon crates:** `{ x: 34, y: 1 }` machine gun, `{ x: 46, y: 4 }` shotgun on the platform x 40..52, `{ x: 92, y: 5 }` rocket on the platform x 90..102, `{ x: 108, y: 1 }` machine gun, `{ x: 150, y: 1 }` shotgun, `{ x: 203, y: 5 }` rocket on the platform x 200..212, `{ x: 234, y: 1 }` machine gun inside the boss arena.

**Prisoners:** `{ x: 42, y: 4 }` 1000 points on the platform x 40..52, `{ x: 82, y: 1 }` 5 grenades, `{ x: 155, y: 4 }` rocket on the platform x 152..162, `{ x: 165, y: 7 }` 1000 points on the platform x 163..173, `{ x: 210, y: 5 }` 5 grenades on the platform x 200..212.

**Mid-boss:** `{ kind: 'celeng', triggerX: 125, spawnX: 130, spawnY: 1, hp: 360 }` — arena `[113, 147]`, 360 hp (override), attacks charge then mortar. Regular spawns are clear of the arena: the soldiers at x 103 end at 105 and the next group starts at x 154.

**Bosses:** `['capung']` — CAPUNG, the flying dragonfly gunship. `bossTrigger` has `bossSpawnX: 250`, `bossSpawnY: 7`, hp 600. It hovers at 7 and never descends while alive, so the hero must aim up. Attacks by phase: phase 1 aimed chin gun (3 bullets 150 ms apart); phase 2 adds a bombing pass (up to 5 bombs every 6.5 units, safe gap between); phase 3 starts with two vertical rain waves 1400 ms apart (4-unit gap 3.5 off the hero centre, sides alternate). The other tank bosses are not used in stage 3. The boss arena is `[228, 272]` around spawnX 250; every regular spawn stays before x 228.

**Setting:** snow mountain base. Uses every current enemy type, with two pits and six platforms. The first pit is 6 units wide (x 70..76); the second is 16 units wide (x 176..192) and is crossed in two jumps via the platform at x 181..187 (top 3).

**Layout sketch (280 world units):**

```
X:0──────────70─76────────────176───192────────────280
Ground: three segments {0,w70}, {76,w100}, {192,w88}, all y=0 h=1
Pits: 70..76 and 176..192 (platform 181..187, y=2, w=6 over the second pit)
Platforms: x=40 (y=3,w=12), x=90 (y=4,w=12), x=152 (y=3,w=10),
           x=163 (y=6,w=10), x=181 (y=2,w=6), x=200 (y=4,w=12)
```

| Spawn X | Type | Count | Formation | Notes |
|---------|------|-------|-----------|-------|
| 50 | soldier | 2 | line |  |
| 58 | drone | 1 | line | altitude=6 |
| 60 | turret | 1 |  |  |
| 88 | shield soldier | 1 |  | walk range 78–99 |
| 97 | grenadier | 1 |  | on the platform top at y=5 |
| 103 | soldier | 2 | line |  |
| 154 | soldier | 2 | line |  |
| 162 | shield soldier | 1 |  | walk range 152–173 |
| 168 | drone | 2 | staggered | altitude=9 |
| 170 | grenadier | 1 |  | on the platform top at y=7 |
| 184 | drone | 1 |  | altitude=8 |
| 198 | turret | 1 |  |  |
| 204 | shield soldier | 1 |  | walk range 194–215 |
| 208 | grenadier | 1 |  | on the platform top at y=5 |
| 216 | soldier | 2 | spread |  |
| 222 | turret | 1 |  |  |
| 225 | soldier | 1 |  |  |
| 214 | drone | 2 | staggered | altitude=9 |

- `bossTrigger.x = 240` — locks camera, spawns CAPUNG at x = 250, y = 7 (flying)
- `endGate.x = 275`, `type = 'boss-cleared'`
- Boss HP: 600. Same 3-phase thresholds; phase changes use the shared `bossPhaseFor` (66 % / 33 %).
- `background`: `{ zDepth: 0, parallaxFactor: 0.2, color: 0x1a2440 }`, `{ zDepth: 5, parallaxFactor: 0.5, color: 0x2a3a5e }`

## Difficulty Pacing Notes

- Stage 1 introduces one enemy type at a time — soldiers first, then turret, then drone
- Stage 2 mixes types earlier, adds verticality and a mandatory pit jump
- Boss arenas: camera locks, brief pause before boss spawns (0.5s) for dramatic effect
- No damage-sponge enemies — soldier = 1 hit, turret = 3 hits, drone = 2 hits

## Validation Conventions

- A pickup lies inside the stage, before `bossTrigger.x`, and sits exactly on a ground or platform top, within its span (1.4 wide).
- A prisoner lies inside the stage, before `bossTrigger.x`, on a ground or platform top, within its span (1 wide). It keeps at least 2 units (edge to edge) from every crate and other prisoner.
- A vehicle lies on one ground segment top for its full width (3.6), before `bossTrigger.x`, outside the mid-boss arena, and at least 2 units (edge to edge) from ground-level crates and prisoners.
- The mid-boss arena `[spawnX - 17, spawnX + 17]` lies on one ground segment with top `spawnY`, starts after `triggerX < spawnX`, ends before `bossTrigger.x`, and contains no regular spawn group (`x` through `x + 2 × (count - 1)`) and no shield-soldier walk range.

Stage configs should satisfy these invariants:

1. All spawn `x` values < `bossTrigger.x`
2. `bossTrigger.x` < `endGate.x` < `length`
3. All platform `x` + `width` values < `length`
4. Exactly one `bossTrigger` per stage
5. `cameraMaxX` = `length` (default)

These are enforced via `bun test` schema checks in `stages/validate.test.ts`.

## Required Tests (see 07-testing-tdd.md)

- Stage 1 config passes all 5 invariants
- Stage 2 config passes all 5 invariants
- Spawn trigger: spawn at x=50 fires when `camera.x` crosses 50, not before
- Spawn trigger: already-fired spawn does not re-fire on stage reload
- Malformed config (missing endGate, spawn after boss trigger) fails validation with descriptive error

### Grenadiers (`enemy-thrower`)
- Stage 1: x 90 on the platform 85..95 (top 6), and x 141 on the platform 130..150 (top 4).
- Stage 2: x 152 on the platform 145..160 (top 7), and x 176 on the platform 170..178 (top 5). Moved from 175 so it stays 2 units from the crate at x 172.
- A spawn with `y` must stand on a ground or platform top at that y for its full 0.8 width (`validate.ts`).
