<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { HERO_IDS, HERO_NAMES, type HeroId } from '$lib/game/heroes.js';
  import { buildPlayerFrames } from '$lib/game/render/factories/player-frames.js';
  import type { Pix } from '$lib/game/render/pixel/pix.js';
  import PixelText from './PixelText.svelte';

  // Hero choice screen: three cards, each with the hero's idle sprite (the highlighted one runs).
  // A choice within OPEN_GUARD_MS of opening is ignored, so the tap that opened the screen cannot pick a card.
  const OPEN_GUARD_MS = 350;
  const IDLE_MS = 350;
  const RUN_MS = 90;

  let { initial, onchoose, onback }: {
    initial: HeroId;
    onchoose: (hero: HeroId) => void;
    onback: () => void;
  } = $props();

  const openedAt = performance.now();
  // the highlight starts on the last used hero
  let highlight = $state<HeroId>(untrack(() => initial));
  let scale = $state(3);
  let fw = $state(0);
  let fh = $state(0);

  const frameCache = new Map<HeroId, Record<string, Pix[]>>();
  function framesFor(h: HeroId): Record<string, Pix[]> {
    let f = frameCache.get(h);
    if (!f) {
      f = buildPlayerFrames(h);
      frameCache.set(h, f);
    }
    return f;
  }

  let root: HTMLElement | undefined = $state();
  let stageEl: HTMLElement | undefined = $state();
  const canvases: Partial<Record<HeroId, HTMLCanvasElement>> = {};
  const cardEls: Partial<Record<HeroId, HTMLButtonElement>> = {};

  // the full-body frame is 96 px wide with empty sides: the card shows only these columns
  const CROP_X = 18;
  const CROP_W = 54;

  // integer pixel scale: as large as the card's sprite area allows, never below 1
  function fitScale(): void {
    const box = stageEl;
    if (!box) return;
    fw = CROP_W;
    fh = framesFor(HERO_IDS[0]).idle[0].h;
    scale = Math.max(1, Math.min(Math.floor(box.clientWidth / fw), Math.floor(box.clientHeight / fh)));
  }

  function drawFrame(h: HeroId, t: number, anim: 'idle' | 'run'): void {
    const canvas = canvases[h];
    if (!canvas) return;
    const list = framesFor(h)[anim];
    const ms = anim === 'run' ? RUN_MS : IDLE_MS;
    const pix = list[Math.floor(t / ms) % list.length];
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (canvas.width !== CROP_W || canvas.height !== pix.h) {
      canvas.width = CROP_W;
      canvas.height = pix.h;
    }
    ctx.clearRect(0, 0, CROP_W, pix.h);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pix.data), pix.w, pix.h), -CROP_X, 0);
  }

  let raf = 0;
  function loop(t: number): void {
    for (const h of HERO_IDS) drawFrame(h, t, h === highlight ? 'run' : 'idle');
    raf = requestAnimationFrame(loop);
  }

  function choose(h: HeroId): void {
    if (performance.now() - openedAt < OPEN_GUARD_MS) return;
    onchoose(h);
  }

  function move(dir: number): void {
    const i = HERO_IDS.indexOf(highlight);
    highlight = HERO_IDS[(i + dir + HERO_IDS.length) % HERO_IDS.length];
    cardEls[highlight]?.focus({ preventScroll: true });
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return; // browser shortcuts
    if (e.key === 'Escape') {
      e.preventDefault();
      onback();
      return;
    }
    const left = e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A';
    const right = e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D';
    const go = e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z';
    if (!left && !right && !go) return;
    // Enter or Space on BACK is a click on BACK, not a hero choice
    if (go && e.target instanceof Element && e.target.closest('.back')) return;
    e.preventDefault();
    // auto-repeat must not move the highlight or start the game
    if (e.repeat) return;
    if (left) move(-1);
    else if (right) move(1);
    else choose(highlight);
  }

  onMount(() => {
    fitScale();
    cardEls[highlight]?.focus({ preventScroll: true });
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => fitScale());
    if (root) ro.observe(root);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });
</script>

<svelte:window onkeydown={onkey} />

<section class="hero-select" bind:this={root} aria-labelledby="hero-select-title">
  <h2 id="hero-select-title" class="sr-only">Choose your hero</h2>
  <div class="heading" aria-hidden="true"><PixelText text="CHOOSE YOUR HERO" color={0xffe060} scale={2} /></div>

  <div class="cards">
    {#each HERO_IDS as h, i (h)}
      <button
        type="button"
        class="card"
        class:on={highlight === h}
        aria-current={highlight === h ? 'true' : undefined}
        aria-label={HERO_NAMES[h]}
        bind:this={cardEls[h]}
        onfocus={() => (highlight = h)}
        onclick={() => choose(h)}
      >
        <span class="stage" {@attach (el) => { if (i === 0) stageEl = el; }}>
          <canvas
            bind:this={canvases[h]}
            class="sprite"
            width={fw || 1}
            height={fh || 1}
            style:width="{(fw || 1) * scale}px"
            style:height="{(fh || 1) * scale}px"
            aria-hidden="true"
          ></canvas>
        </span>
        <span class="name" aria-hidden="true"><PixelText text={HERO_NAMES[h]} color={highlight === h ? 0xffe060 : 0xffffff} scale={2} /></span>
      </button>
    {/each}
  </div>

  <p class="note">All heroes play the same.</p>
  <button type="button" class="back" onclick={onback}>BACK</button>
</section>

<style>
  .hero-select {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2.5cqh;
    padding: 3cqh 3cqw;
    padding-top: calc(3cqh + var(--sa-t, 0px));
    padding-bottom: calc(3cqh + var(--sa-b, 0px));
    padding-left: calc(3cqw + var(--sa-l, 0px));
    padding-right: calc(3cqw + var(--sa-r, 0px));
    background: linear-gradient(#2a1838 0%, #3a2a4a 55%, #3a4250 100%);
    color: #fff;
    overflow: hidden;
    z-index: 5;
  }
  .heading { display: flex; justify-content: center; }
  .heading :global(canvas) { image-rendering: pixelated; }
  .cards {
    display: flex;
    justify-content: center;
    align-items: stretch;
    gap: 3cqw;
    width: 100%;
    min-height: 0;
    flex: 1 1 auto;
    max-height: 60cqh;
  }
  .card {
    flex: 1 1 0;
    min-width: 0;
    max-width: 30cqw;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 1cqh;
    padding: 2cqh 1cqw;
    background: #1b1230;
    color: inherit;
    font: inherit;
    border: 3px solid #4a3a6a;
    border-radius: 0;
    box-shadow: 0 4px 0 #0c0818;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .card.on {
    border-color: #ffe060;
    background: #2a1c44;
    box-shadow: 0 0 0 2px #ffe060, 0 4px 0 #0c0818;
  }
  .card:hover { transform: translateY(-2px); }
  .card:focus-visible { outline: 3px solid #9ae8dc; outline-offset: 3px; }
  .stage { flex: 1 1 auto; min-height: 0; width: 100%; position: relative; overflow: hidden; display: flex; align-items: flex-end; justify-content: center; }
  .sprite { position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); display: block; image-rendering: pixelated; }
  .name { display: flex; justify-content: center; }
  .note { margin: 0; font-size: clamp(0.6rem, 2.2cqh, 0.8rem); color: #d8cfe8; text-align: center; }
  .back {
    position: absolute;
    left: calc(2cqw + var(--sa-l, 0px));
    bottom: calc(2cqh + var(--sa-b, 0px));
    padding: 4px 12px;
    background: #120a20;
    color: #fff;
    font: inherit;
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    border: 2px solid #8a7ab0;
    cursor: pointer;
  }
  .back:focus-visible { outline: 3px solid #9ae8dc; outline-offset: 2px; }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
  @media (prefers-reduced-motion: reduce) { .card:hover { transform: none; } }
</style>
