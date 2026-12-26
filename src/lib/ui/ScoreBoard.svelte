<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import PixelText from './PixelText.svelte';
  import PixelIcon from './PixelIcon.svelte';
  import { heroFaceIcon } from './icons.js';
  import { HERO_NAMES } from '$lib/game/heroes.js';
  import { TOP_COUNT, type ScoreEntry } from '$lib/scores/rules.js';
  import { fetchTop } from '$lib/scores/client.js';

  let {
    initial = null,
    onback,
  }: {
    initial?: { top: ScoreEntry[]; rank: number | null } | null;
    onback: () => void;
  } = $props();

  type BoardState = 'loading' | 'ready' | 'empty' | 'offline' | 'error';

  let status = $state<BoardState>(
    untrack(() => (initial ? (initial.top.length > 0 ? 'ready' : 'empty') : 'loading')),
  );
  let entries = $state<ScoreEntry[]>(untrack(() => initial?.top ?? []));
  const ownRank = untrack(() => initial?.rank ?? null);
  let root: HTMLElement | undefined = $state();

  async function load(): Promise<void> {
    status = 'loading';
    const result = await fetchTop(fetch);
    if (result.ok) {
      entries = result.top;
      status = entries.length > 0 ? 'ready' : 'empty';
      return;
    }
    status = result.error === 'offline' ? 'offline' : 'error';
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onback();
    }
  }

  onMount(() => {
    root?.focus({ preventScroll: true });
    if (!untrack(() => initial)) void load();
  });
</script>

<svelte:window onkeydown={onkey} />

<section class="board" bind:this={root} tabindex="-1" aria-labelledby="top-scores-title">
  <h2 id="top-scores-title" class="sr-only">Top 20 scores</h2>
  <div class="heading" aria-hidden="true"><PixelText text="TOP 20" color={0xffe060} scale={2} /></div>

  <div class="body">
    {#if status === 'loading'}
      <p class="state" role="status">LOADING SCORES</p>
    {:else if status === 'offline'}
      <p class="state" role="status">NO INTERNET. TRY AGAIN LATER</p>
      <button type="button" class="btn btn-primary" onclick={() => void load()}>RETRY</button>
    {:else if status === 'error'}
      <p class="state" role="status">SERVER BUSY. TRY AGAIN LATER</p>
      <button type="button" class="btn btn-primary" onclick={() => void load()}>RETRY</button>
    {:else if status === 'empty'}
      <p class="state" role="status">NO SCORES YET. BE THE FIRST!</p>
    {:else}
      <div class="row row-head" aria-hidden="true">
        <span class="rank">#</span>
        <span class="name">NAME</span>
        <span class="hero"></span>
        <span class="stage">STAGE</span>
        <span class="score">SCORE</span>
      </div>
      <ol class="list" aria-label="Top scores">
        {#each entries as entry (entry.rank)}
          <li class="row" class:own={ownRank !== null && entry.rank === ownRank} aria-current={ownRank !== null && entry.rank === ownRank ? 'true' : undefined}>
            <span class="rank">#{entry.rank}</span>
            <span class="name">{entry.name}</span>
            <span class="hero"><PixelIcon build={() => heroFaceIcon(entry.hero)} scale={2} label={HERO_NAMES[entry.hero]} /></span>
            <span class="stage">{entry.won ? `${entry.stage} CLEAR` : `${entry.stage}`}</span>
            <span class="score">{entry.score}</span>
          </li>
        {/each}
      </ol>
      {#if ownRank !== null && ownRank > TOP_COUNT}
        <p class="own-rank">YOUR RANK: #{ownRank}</p>
      {/if}
    {/if}
  </div>

  <button type="button" class="btn btn-alt back" onclick={onback}>BACK</button>
</section>

<style>
  .board {
    position: absolute;
    inset: 0;
    z-index: 30;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: clamp(4px, 1.2cqh, 8px);
    padding-top: calc(clamp(5px, 1.6cqh, 10px) + var(--sa-t, 0px));
    padding-right: calc(clamp(8px, 2cqw, 18px) + var(--sa-r, 0px));
    padding-bottom: calc(clamp(5px, 1.6cqh, 10px) + var(--sa-b, 0px));
    padding-left: calc(clamp(8px, 2cqw, 18px) + var(--sa-l, 0px));
    background: rgba(12, 6, 16, 0.94);
    color: #fff;
    font-family: 'Courier New', monospace;
    overflow: hidden;
    outline: none;
  }
  .heading { display: flex; justify-content: center; flex: none; }
  .body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: clamp(3px, 1cqh, 6px);
    width: 100%;
    max-width: min(100%, 640px);
    flex: 1 1 auto;
    min-height: 0;
  }
  .state {
    margin: auto 0;
    padding: 0 6px;
    font-size: clamp(0.75rem, 2.5cqh, 0.95rem);
    font-weight: bold;
    text-align: center;
    color: #ffe9c0;
  }
  .row {
    display: grid;
    grid-template-columns: 2.4em minmax(0, 1fr) 30px 4.6em 4.2em;
    align-items: center;
    gap: 6px;
    width: 100%;
    box-sizing: border-box;
    padding: 2px 6px;
    font-size: clamp(0.72rem, 2.3cqh, 0.95rem);
    line-height: 1.15;
  }
  .row-head {
    flex: none;
    color: #bfb0d8;
    font-size: clamp(0.58rem, 1.9cqh, 0.75rem);
    border-bottom: 1px solid #4a3a6a;
    padding-bottom: 3px;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y;
    -webkit-overflow-scrolling: touch;
  }
  .list .row { min-height: 28px; border: 1px solid transparent; }
  .list .row.own {
    background: rgba(255, 224, 96, 0.14);
    border-color: var(--gold, #ffe060);
    color: var(--gold, #ffe060);
  }
  .rank { color: var(--gold, #ffe060); font-weight: bold; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: bold; }
  .hero { display: flex; justify-content: center; }
  .stage { white-space: nowrap; }
  .score { text-align: right; font-weight: bold; }
  .own-rank {
    margin: 0;
    flex: none;
    font-size: clamp(0.68rem, 2.2cqh, 0.85rem);
    font-weight: bold;
    color: var(--gold, #ffe060);
  }
  .back { flex: none; }
  .btn {
    min-height: 44px;
    padding: 6px 24px;
    font: bold clamp(0.8rem, 2.4cqh, 1rem) 'Courier New', monospace;
    letter-spacing: 0.1em;
    border: 3px solid var(--ink, #120812);
    border-radius: 4px;
    cursor: pointer;
    touch-action: manipulation;
  }
  .btn-primary {
    background: linear-gradient(#fff3a0, var(--gold, #ffe060) 55%, #c8801a);
    color: var(--ink, #120812);
    box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.25), 0 4px 0 var(--ink, #120812);
  }
  .btn-alt {
    background: linear-gradient(#5a4488, #3a2a60 55%, #241640);
    color: #ffe9c0;
    box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.25), 0 4px 0 var(--ink, #120812);
  }
  .btn:focus-visible { outline: 3px solid #9ae8dc; outline-offset: 2px; }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
</style>
