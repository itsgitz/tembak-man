<script lang="ts">
  import { onMount } from 'svelte';
  import type { Snippet } from 'svelte';
  import { gameState } from '$lib/game/state.svelte.js';
  import { isUpdateReady, shouldCheckForUpdate } from '$lib/pwa/updates.js';

  const { children }: { children: Snippet } = $props();

  let updateReady = $state(false);
  let dismissed = $state(false); // "Later": hidden for this page session
  // never over play: the controls sit under the banner's area
  // hidden on the hero choice screen too, so it never covers a card
  const showBanner = $derived(updateReady && !dismissed && gameState.screen !== 'playing' && gameState.screen !== 'select');

  let reg: ServiceWorkerRegistration | null = null;
  let applying = false; // true only in the tab where the player tapped Update
  let reloaded = false; // one reload per tab
  let lastCheck: number | null = null;

  function refresh() {
    updateReady = isUpdateReady(reg, !!navigator.serviceWorker.controller);
  }

  function reloadOnce() {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  }

  async function register() {
    try {
      const r = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      reg = r;
      refresh();
      r.addEventListener('updatefound', () => {
        const worker = r.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') refresh();
        });
      });
    } catch (err) {
      console.warn('service worker registration failed', err);
    }
  }

  function checkForUpdate() {
    const now = Date.now();
    if (!reg || !shouldCheckForUpdate(lastCheck, now)) return;
    lastCheck = now;
    reg.update().catch(() => {});
  }

  function applyUpdate() {
    if (applying) return; // double tap
    applying = true;
    const waiting = reg?.waiting;
    if (!waiting) {
      reloadOnce();
      return;
    }
    waiting.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => {
      if (applying) reloadOnce(); // fallback if controllerchange never fires
    }, 3000);
  }

  onMount(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    const onControllerChange = () => {
      if (applying) reloadOnce();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    };
    const start = () => void register();

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', onVisible);
    // register after load so the first screen is not slowed
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('load', start);
    };
  });
</script>

{@render children()}

{#if showBanner}
  <div class="update-frame">
    <div class="update-banner" role="status">
      <span class="msg">New version ready.</span>
      <div class="actions">
        <button type="button" class="update-btn" onclick={applyUpdate}>Update</button>
        <button type="button" class="later-btn" onclick={() => (dismissed = true)}>Later</button>
      </div>
    </div>
  </div>
{/if}

<style>
  :global(*, *::before, *::after) {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  :global(html, body) {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #1a1a2e;
  }

  /* Full-screen layer that ignores touches. Only the banner takes them. */
  .update-frame {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 9999;
    --sa-t: env(safe-area-inset-top);
    --sa-r: env(safe-area-inset-right);
    --sa-b: env(safe-area-inset-bottom);
    --sa-l: env(safe-area-inset-left);
  }

  /* Touch portrait: the same 90 degree turn as .root in +page.svelte, so the banner reads like the game.
     Content left = physical top, content top = physical right. */
  @media (orientation: portrait) and (pointer: coarse) {
    .update-frame {
      width: 100vh;
      width: 100dvh;
      height: 100vw;
      height: 100dvw;
      transform-origin: 0 0;
      transform: translateX(100vw) rotate(90deg);
      transform: translateX(100dvw) rotate(90deg);
      --sa-t: env(safe-area-inset-right);
      --sa-r: env(safe-area-inset-bottom);
      --sa-b: env(safe-area-inset-left);
      --sa-l: env(safe-area-inset-top);
    }
  }

  /* top-left of the content, clear of the menu's HI-SCORE (top-right) and START (lower centre) */
  .update-banner {
    position: absolute;
    top: calc(8px + var(--sa-t));
    left: calc(8px + var(--sa-l));
    max-width: calc(100% - 16px - var(--sa-l) - var(--sa-r));
    pointer-events: auto;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
    align-items: center;
    padding: 6px 8px;
    background: #1a1a2e;
    color: #f0e040;
    border: 2px solid #f0e040;
    font-family: 'Courier New', monospace;
    font-size: 14px;
    font-weight: bold;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  @media (orientation: portrait) and (pointer: coarse) {
    /* narrow column: keeps the rotated banner thin across the logo */
    .update-banner {
      flex-direction: column;
      align-items: stretch;
      max-width: 180px;
    }
  }

  .update-banner button {
    min-height: 40px;
    min-width: 72px;
    padding: 0 12px;
    font-family: inherit;
    font-weight: bold;
    font-size: 14px;
    cursor: pointer;
    border: 2px solid #f0e040;
  }

  .update-btn {
    background: #f0e040;
    color: #1a1a2e;
  }

  .later-btn {
    background: transparent;
    color: #f0e040;
  }
</style>
