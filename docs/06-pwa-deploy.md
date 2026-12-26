# PWA & Deployment

## PWA via @vite-pwa/sveltekit

Install:
```bash
bun add -d @vite-pwa/sveltekit vite-plugin-pwa
```

Configure in `vite.config.ts`:

```typescript
import { sveltekit } from '@sveltejs/kit/vite'
import { SvelteKitPWA } from '@vite-pwa/sveltekit'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    sveltekit(),
    SvelteKitPWA({
      registerType: 'prompt',   // show "update available" UI, don't auto-reload
      manifest: {
        name: 'TembakMan',
        short_name: 'TembakMan',
        description: 'A side-scrolling run-and-gun game that runs in your browser and works offline.',
        theme_color: '#1a1a2e',
        background_color: '#1a1a2e',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        start_url: '/',
        icons: [
          { src: '/icons/icon-128.png', sizes: '128x128', type: 'image/png' },
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
})
```

### Why `registerType: 'prompt'`

Auto-update (`autoUpdate`) silently reloads the game mid-session if a new version is deployed. For a game, this is disruptive. `prompt` keeps the new worker waiting until the player taps **Update** in the banner.

### What is in place (no virtual module)

The project does not use the `useRegisterSW` hook or `virtual:pwa-register`. `src/routes/+layout.svelte` does the work by hand:

- **Registration:** in production builds only (`import.meta.env.PROD`), it calls `navigator.serviceWorker.register('/sw.js', { scope: '/' })` after the window `load` event. Failures are caught and logged as a warning. Dev mode registers nothing.
- **Banner rule:** the banner shows only when a new worker is waiting and an old worker still controls the page. A first install never shows it. This is checked at load (already waiting) and on `updatefound` + `statechange` (found later). The rule lives in `src/lib/pwa/updates.ts`.
- **Update check:** when the page becomes visible again, it calls `registration.update()`, at most once per 10 minutes.
- **Apply:** Update posts `SKIP_WAITING` to the waiting worker. Only the tab that was tapped reloads, once, on `controllerchange`. A 3 s fallback reload covers the case where `controllerchange` never fires. A double tap is safe.
- **Placement:** the banner is hidden while `gameState.screen === 'playing'`, so it never covers the game controls. It shows on the menu and on game over. In touch portrait it is turned 90 degrees clockwise with the game root, at the content's top-left, inside the safe-area insets. "Later" hides it for the rest of the page session.

## Offline Play

The game itself has **all assets procedural** (generated in JS/Three.js), so the only files needed for a full offline session are the built JS, CSS, and HTML. Workbox precaching the `**/*.{js,css,html}` glob covers the complete app.

The online scoreboard calls `/api/scores`, but the API is never cached and never required for play. Workbox `navigateFallbackDenylist` excludes `/api/`, and there is no runtime caching strategy. Once the service worker is installed and the shell is precached, the game runs fully offline (until a new version prompts update). Score panels show a short offline message.

`/` is precached, and navigations such as `/?x=1` are served from the same entry when offline. Verified in headless Chromium with the network off and the server stopped.

## Web App Manifest Notes

- `orientation: 'landscape'` — prevents portrait lock prompts on mobile for a side-scroller
- `display: 'fullscreen'` (with `display_override: ['fullscreen', 'standalone']`) — hides browser chrome when installed; maximizes canvas area
- Icons must exist in `static/icons/`. Generate from a single source PNG using any icon generator (squoosh, pwa-asset-generator). At MVP, even a placeholder colored square suffices for installability.

## Vercel Deployment

### SvelteKit Config

```typescript
// svelte.config.js
import adapter from '@sveltejs/adapter-vercel'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'

export default {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ runtime: 'nodejs22.x', regions: ['sin1'] }),
  },
}
```

### Game Route: Prerendered, No SSR

The game route (`src/routes/+page.svelte`) is a pure client-side canvas app. Disable SSR and enable prerendering:

```typescript
// src/routes/+page.ts
export const prerender = true
export const ssr = false
```

`prerender = true` tells SvelteKit to emit a static HTML shell at build time. `ssr = false` skips server-side rendering (Three.js and `window`/`document` would fail on the server anyway). Combined result: Vercel serves a static HTML file; the browser hydrates and runs the game client-side.

### Deploy Steps

```bash
# 1. Install dependencies
bun install

# 2. Build
bun run build   # delegates to vite build via SvelteKit

# 3. Deploy to Vercel (first time — link project)
bunx vercel

# 4. Subsequent deploys
bunx vercel --prod
```

Or connect the GitHub repo to Vercel for automatic deploys on push to `main`. Vercel auto-detects SvelteKit via `@sveltejs/adapter-vercel`.

### Caching Headers Warning

Vercel's default long-cache headers (`Cache-Control: max-age=31536000`) are correct for hashed JS/CSS files but **must not apply to:**

- `/sw.js` — service worker must be served with `Cache-Control: no-cache` so browsers always check for updates
- `/manifest.webmanifest` — same; browsers cache manifests aggressively

Configure in `vercel.json`:

```json
{
  "headers": [
    {
      "source": "/sw.js",
      "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
    },
    {
      "source": "/manifest.webmanifest",
      "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
    }
  ]
}
```

## Online Scores Database (Neon Postgres)

- Vercel environment variables: `DATABASE_URL` (Production and Preview; the server reads it at runtime from `$env/dynamic/private`) and `DATABASE_URL_UNPOOLED` (Production; the migration reads it during the build). The Neon integration adds both. Do not commit them.
- The table definitions live in `src/lib/server/scores/schema.ts`. The SQL files in `drizzle/` are generated from this schema and committed to Git. The game server runs no statement that creates or changes tables.
- `vercel.json` runs `bun run build && bun run db:migrate` for a build. The build runs first, so a failed build never touches the database. A failed migration fails the deploy, and the live version stays online.
- Only a Production deploy applies migrations (`VERCEL_ENV === 'production'`). A Preview deploy and a local run skip them and exit 0. Use `MIGRATE=1 bun run db:migrate` for a deliberate manual run.
- The migration script uses only `DATABASE_URL_UNPOOLED`, the direct connection that the Neon integration adds. A pooled connection cannot hold the lock. The script holds one connection with a session advisory lock, so two deploys that start together do not apply a file twice. The second one waits up to two minutes for the first. Applied files are recorded in `drizzle.__drizzle_migrations`. It prints only a fixed message and a SQLSTATE code on failure; the connection string never appears in the output.

### How to change a score table

1. Edit `src/lib/server/scores/schema.ts`.
2. Run `bun run db:generate`. Read the new SQL file in `drizzle/` before you commit it.
3. Commit the SQL file, the snapshot and `drizzle/meta/_journal.json`. Push to `master`. The Production deploy applies the file before the new version goes live.

Keep these rules:

- Never edit a migration file that an environment has already applied. Add a new migration file instead.
- Preview and Production use the same database, and a Preview deploy never applies a migration. A Preview that needs a new column fails until Production has applied the migration.
- The new version and the version that is still live run together during a deploy. Each migration must also work with the version that is still live. Add a column or table first. Remove an old column or table in a later deploy.
- The first migration uses `CREATE TABLE IF NOT EXISTS`, a check before `CREATE INDEX`, and constraints inline in the table. These guards were added by hand; later files stay as generated. It is safe on an empty database and on the database that already has the tables, and it keeps every row.
- Migrations go forward only. A Vercel rollback to an older version does not undo them, so it works only while the tables still fit that version. Undo a change with a new migration.
- One statement may take 60 seconds, and all new files run in one transaction. `CREATE INDEX CONCURRENTLY` does not work there.
- Local database: set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to your own Postgres database and run `MIGRATE=1 bun run db:migrate` once before you use the scores. The local server needs a Neon address, because its driver talks to Neon over HTTP. Without a database, the game works and the score list shows an error message.
- `bun run db:check` checks the migration files. `bun test` fails if `schema.ts` changes without a new migration.
- To delete a bad entry, open the Neon SQL editor and run:
  ```sql
  DELETE FROM scores WHERE id = 123;
  ```
  Find the row first with `SELECT id, name, score, created_at FROM scores ORDER BY created_at DESC LIMIT 50;`.
- The server stores name, score, hero, stage, won flag, time and a random run key, plus a scrambled client key in `score_limits` (rows older than one hour are cleaned up). It never stores or logs the raw IP or the database URL.

## Install Prompt (Optional MVP Enhancement)

Add a native "Add to Home Screen" prompt using the `beforeinstallprompt` event in `+layout.svelte`. Display a small banner encouraging install. Not required for MVP but improves PWA completeness score.
