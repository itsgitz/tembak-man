# TembakMan

A pixel-art run-and-gun game that runs in your browser. "Tembak" means "shoot" in Indonesian. Run, jump, aim up, crouch under bullets, throw grenades, drive an armoured tank, and destroy the boss at the end of each stage.

Choose one of three heroes (CAPING, KURIR or PENDEKAR). They all play the same. Each stage has its own boss.

It works on phones and laptops. There is no login and no download, and you can install it as an app and play offline.

**Play:** https://tembak-man.lkscc.my.id

---

## Controls

### Phone

Play in landscape. On Android, the game asks for fullscreen and landscape when you tap START. On other phones, turn the phone sideways.

| Control | Action |
|---------|--------|
| Left thumb, anywhere on the left side | Floating stick: push left or right to run, up to aim up, down to crouch |
| Large red button | Shoot (hold) |
| Jump button (jumping person) | Jump |
| Blue button | Throw a grenade (fire the tank cannon while driving) |
| Left stick up + Jump button | Get out of the tank (push up and tap Jump) |

On phones that support it, the game vibrates briefly for a hero hit, an explosion and a boss defeat. Pause has a VIBRATION ON/OFF button, and the setting is remembered.

### Keyboard

| Key | Action |
|-----|--------|
| `←` `→` or `A` `D` | Run |
| `↑` or `W` | Aim up (hold). On a tank: get in (press anew) |
| `↓` or `S` | Crouch (hold, on the ground). A crouched hero does not run, and soldier bullets pass over |
| `Space` | Jump. In a tank: hold `↑`/`W` and press Space to get out |
| `Z` or `X` | Shoot (hold) |
| `C` | Throw a grenade |
| `P` or `Esc` | Pause or continue |

You have 3 lives, and 10 grenades for each life. If you fall in a pit, you lose a life and return to the ground just before that pit, briefly invincible.

A wooden ammo crate with a teal band holds a machine gun: it fires faster, uses one round per shot, and holds up to 200 rounds. When the rounds run out, or you lose a life, you go back to the normal gun.

A red-banded crate holds a shotgun: five pellets per shell, deadly at close range, with a short reach. A yellow and black crate holds a rocket launcher: its slow rocket explodes on contact and hurts everything near the blast.

Close range: when a soldier, a turret or any other ground enemy stands right in front of you on the ground, Shoot swings a knife instead of firing. The knife uses no ammo, kills every such enemy in reach at once, and gives double points. It does not hit flying enemies or the boss, and aim up always uses the gun.

Soldier: when you come within reach he walks toward you, stops at shooting distance and fires. His first shot gives you 0.7 s to react, and a crouch dodges it. He never steps off his ground or platform. Two soldiers that arrive together stand apart. Enemies near a pit stop at the edge.

Shield soldier: his riot shield stops bullets from the front. When you are close he warns you for 0.6 s, then rushes. After the rush his shield is down for 0.9 s, so shoot him then. The knife, grenades, rockets and shots from behind always work.

Grenadier: a grenadier on a platform (or the ground) waits for the hero to come within 15 units, never throws from off screen, shows a 0.6 s wind-up with a red and yellow blink, then lobs a dark red grenade in an arc to where the hero's feet were. It bursts there after 1.1 s. A hero who stands still is hit; a hero who runs away is not. The blast never hurts enemies, prisoners or crates.

The three stages are Jungle Outpost, Industrial Fortress and Snow Summit. Each stage has a mid-boss that blocks the way before the final boss. Stage 1 has CELENG, an armoured wild boar with a back mortar that charges and lobs two grenades. Stage 2 has BAJAJ, an armoured orange and blue three-wheeler with a roof gun that charges and fires a low three-shot burst (crouch to pass under it). Stage 3 has CELENG again, toughened to 360 hp. They warn before each attack, hold the camera in an arena, and drop 2000 points when they fall. The way opens, and the final boss still waits at the end.

The final boss of stage 3 is CAPUNG, an armoured dragonfly gunship. It hovers out of reach, so aim up with `↑` or `W` and move to avoid its attacks. It warns before every attack, and its three phases add new ones: aimed chin-gun bursts, bombs dropped along a pass with a safe gap between them, and two waves of vertical rain with a four-unit gap. Its victory shows after its long fall and crash.

Tied prisoners wait in each stage. Touch one to free it: it gives 300 points and drops a reward (a weapon, 5 grenades, or bonus points), then runs away. You can carry up to 20 grenades.

Stage 2 has an empty tank, KURA, an armoured turtle on treads. Stand on it and press `↑` or `W` to get in. Hold `↑` or `W` and press Space to get out. While driving: move, jump, fire the unlimited hull machine gun with Shoot, and fire the cannon with Grenade (12 shells, 1.2 s between shots). Hold `↑` or `W` to aim either gun straight up. The tank has 8 armour points; hits cost armour, not lives. It crushes soldiers, shield soldiers (even with the shield up) and grenadiers, and it explodes safely at 0 armour, throwing the hero out with 2000 ms of invincibility. It cannot pick up weapon crates; get out for those. Prisoners and grenade/points rewards still work while driving.

---

## Online High Scores

After a game with a score above zero, choose SEND SCORE on the game-over or victory screen. Type a 3 to 8 letter name on the on-screen A to Z keys or the keyboard, then press SEND. On success the top 20 list opens with your row highlighted. From the title screen, TOP 20 shows the best 20 scores at any time. The list shows rank, name, hero face, stage reached (or CLEAR when the run was won) and score. The game works fully offline. The score panels show a short message and never stop the game when the network or server is unavailable.

Names are stored in your browser as the last used name.

**Privacy:** the online scoreboard stores the name, score, hero, stage reached, won flag and time of each score, with a random ID for that run. It stores no email, account or tracking ID. It also keeps a scrambled one-way key derived from your network address for about one hour, to limit spam. The raw address is never stored or logged.

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| UI | Svelte 5 (runes) + SvelteKit |
| Game core | Plain TypeScript, no framework imports |
| Renderer | Three.js, orthographic camera, pixel-art sprites |
| Art and sound | All made in code: no image or audio files in the game |
| Build | Vite via SvelteKit |
| Package manager and test runner | Bun |
| PWA | `@vite-pwa/sveltekit` (Workbox) |
| Deploy | Vercel + `@sveltejs/adapter-vercel` (Neon Postgres for online scores) |

---

## Getting Started

```bash
bun install       # install dependencies (first time only)
bun run dev       # dev server → http://localhost:5173
bun test          # unit tests
bun run build     # production build → .vercel/output
bun run preview   # serve the production build → http://localhost:4173
bun run db:migrate # apply pending score migrations (production only; MIGRATE=1 to run by hand)
```

Score table changes: edit `src/lib/server/scores/schema.ts`, run `bun run db:generate`, read the new SQL in `drizzle/`, and commit it with the snapshot and journal. See [`docs/06-pwa-deploy.md`](docs/06-pwa-deploy.md).

---

## Project Structure

```
src/
  lib/
    game/
      entities/     player, enemies, bosses, bullets, grenades, terrain
      systems/      input, collision, scoring, spawning, boss AI, arena, respawn
      stages/       stage data and its checks
      audio/        synthesised sound effects and music
      render/       Three.js scene, sprites, effects, backgrounds
      game.ts       connects the systems and runs the stages
      loop.ts       fixed 60 Hz game loop
      events.ts     event bus between the core, renderer and audio
    ui/             title art, pixel text, icons, touch stick, score panels
    scores/         shared score rules and the browser client
  routes/           the game page, HUD and overlays, /api/scores endpoint
```

## How It Fits Together

- **The game core does not know the screen.** Entities, systems and stages are plain TypeScript, so `bun test` runs them without a browser.
- **An event bus connects the parts.** The core sends events such as `shoot`, `explosion` and `boss-phase`. The renderer and the audio engine listen to them.
- **Sprites are painted in code.** Pure functions paint each animation frame into a pixel buffer. The renderer packs the frames into one texture for each character.
- **Touch and keyboard share one action map.** Both set the same actions, and the game core reads only those.

---

## Docs

- [`docs/`](docs/): architecture, game loop, systems, rendering, stages, deploy and tests. Start with [`docs/00-overview.md`](docs/00-overview.md).
- [Issues](https://github.com/itsgitz/tembak-man/issues): planned features. [#1](https://github.com/itsgitz/tembak-man/issues/1) is the full plan.

## License

[MIT](LICENSE)
