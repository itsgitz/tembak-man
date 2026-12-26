<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import PixelText from './PixelText.svelte';
  import { NAME_MAX, NAME_MIN, type ScoreEntry } from '$lib/scores/rules.js';
  import type { SendResult } from '$lib/scores/client.js';

  let {
    score,
    initialName = null,
    send,
    onsuccess,
    onback,
  }: {
    score: number;
    initialName?: string | null;
    send: (name: string) => Promise<SendResult>;
    onsuccess: (result: { rank: number; top: ScoreEntry[] }, name: string) => void;
    onback: () => void;
  } = $props();

  const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const MESSAGES: Record<string, string> = {
    offline: 'NO INTERNET. TRY AGAIN LATER',
    unavailable: 'SERVER BUSY. TRY AGAIN LATER',
    'too-many': 'TOO MANY SENDS. WAIT 10 MINUTES',
    'bad-name': 'CHOOSE ANOTHER NAME',
    'bad-score': 'SCORE NOT ACCEPTED',
  };

  let name = $state(untrack(() => (initialName ?? '').slice(0, NAME_MAX)));
  let sending = $state(false);
  let status = $state('');
  let closed = false;
  let root: HTMLElement | undefined = $state();

  function goBack(): void {
    closed = true;
    onback();
  }

  function append(ch: string): void {
    if (sending || name.length >= NAME_MAX) return;
    name += ch;
  }

  function del(): void {
    if (sending) return;
    name = name.slice(0, -1);
  }

  async function submit(): Promise<void> {
    if (sending || name.length < NAME_MIN) return;
    sending = true;
    status = 'SENDING';
    const sentName = name;
    const result = await send(sentName);
    if (closed) return;
    if (result.ok) {
      sending = false;
      status = '';
      onsuccess({ rank: result.rank, top: result.top }, sentName);
      return;
    }
    sending = false;
    status = MESSAGES[result.error] ?? MESSAGES.unavailable;
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      goBack();
      return;
    }
    if (e.key === 'Enter') {
      // Enter sends. On a button that has the focus (Tab), it presses that button.
      if (e.target instanceof Element && e.target.closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      void submit();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) del();
      return;
    }
    if (/^[a-z]$/i.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) append(e.key.toUpperCase());
    }
  }

  onMount(() => {
    root?.focus({ preventScroll: true });
  });
</script>

<svelte:window onkeydown={onkey} />

<section class="entry-panel" bind:this={root} tabindex="-1" aria-labelledby="send-score-title">
  <h2 id="send-score-title" class="sr-only">Send score</h2>
  <div class="heading" aria-hidden="true"><PixelText text="SEND SCORE" color={0xffe060} scale={2} /></div>
  <div class="score-line"><PixelText text="SCORE {score.toString().padStart(7, '0')}" color={0xffffff} scale={2} /></div>

  <div class="slots" role="group" aria-label={`Name ${name || 'empty'}`}>
    {#each Array(NAME_MAX) as _, i (i)}
      <span class="slot" class:filled={i < name.length}>{name[i] ?? '_'}</span>
    {/each}
  </div>

  <!-- mousedown does not take focus, so Enter still sends after a click on a letter -->
  <div class="key-grid" role="group" aria-label="Letters">
    {#each KEYS as ch (ch)}
      <button type="button" class="key" disabled={sending} onmousedown={(e) => e.preventDefault()} onclick={() => append(ch)} aria-label={ch}>{ch}</button>
    {/each}
    <button type="button" class="key key-del" disabled={sending} onmousedown={(e) => e.preventDefault()} onclick={del} aria-label="Delete">DEL</button>
  </div>

  <p class="status" role="status">{status}</p>

  <div class="actions">
    <button type="button" class="btn btn-primary" disabled={sending || name.length < NAME_MIN} onclick={() => void submit()}>SEND</button>
    <button type="button" class="btn btn-alt" onclick={goBack}>BACK</button>
  </div>
</section>

<style>
  .entry-panel {
    position: absolute;
    inset: 0;
    z-index: 30;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(3px, 1cqh, 6px);
    padding-top: calc(clamp(6px, 2cqh, 12px) + var(--sa-t, 0px));
    padding-right: calc(clamp(8px, 2cqw, 18px) + var(--sa-r, 0px));
    padding-bottom: calc(clamp(6px, 2cqh, 12px) + var(--sa-b, 0px));
    padding-left: calc(clamp(8px, 2cqw, 18px) + var(--sa-l, 0px));
    background: rgba(12, 6, 16, 0.94);
    color: #fff;
    font-family: 'Courier New', monospace;
    overflow: hidden;
    outline: none;
  }
  .heading, .score-line { display: flex; justify-content: center; flex: none; }
  .slots { display: flex; gap: clamp(2px, 0.8cqw, 5px); flex: none; }
  .slot {
    width: clamp(24px, 5.2cqw, 34px);
    height: clamp(24px, 8.4cqh, 36px);
    display: grid;
    place-items: center;
    box-sizing: border-box;
    background: #1b1230;
    border: 2px solid #4a3a6a;
    color: #6a5a8a;
    font: bold clamp(0.85rem, 3.2cqh, 1.15rem) 'Courier New', monospace;
    line-height: 1;
  }
  .slot.filled { color: var(--gold, #ffe060); border-color: #8a7ab0; }
  .key-grid {
    display: grid;
    grid-template-columns: repeat(9, minmax(0, 1fr));
    gap: clamp(2px, 0.8cqh, 5px);
    width: min(100%, 620px);
    flex: none;
  }
  .key {
    min-height: 44px;
    min-width: 0;
    padding: 0;
    background: #241a2e;
    color: #fff;
    font: bold clamp(1rem, 3.4cqh, 1.3rem) 'Courier New', monospace;
    border: 2px solid #4a3a6a;
    box-shadow: 0 2px 0 var(--ink, #120812);
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .key:active:not(:disabled) { transform: translateY(2px); box-shadow: none; }
  .key:focus-visible, .btn:focus-visible { outline: 3px solid #9ae8dc; outline-offset: 2px; }
  .key:disabled { opacity: 0.5; cursor: default; }
  .key-del { background: #3a1a28; border-color: #8a4a5a; font-size: clamp(0.75rem, 2.4cqh, 0.95rem); }
  .status {
    min-height: 1.2em;
    margin: 0;
    font-size: clamp(0.62rem, 2.1cqh, 0.82rem);
    font-weight: bold;
    letter-spacing: 0.04em;
    color: #ffe9c0;
    text-align: center;
    flex: none;
  }
  .actions { display: flex; gap: clamp(6px, 2cqw, 14px); justify-content: center; flex: none; }
  .btn {
    min-height: 44px;
    padding: 6px 22px;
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
  .btn:disabled { opacity: 0.45; cursor: default; }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
</style>
