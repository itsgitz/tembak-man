<script lang="ts">
  import { onDestroy } from 'svelte';
  import { NONE, digitize, toContent, trackFloating, type Point, type StickOut } from './stick.js';

  // Floating analog stick (left thumb). The ring appears under the thumb and trails it past its radius.
  // Decorative for assistive tech: the game's keyboard and button paths carry the same actions.
  let { onchange }: { onchange: (out: StickOut) => void } = $props();

  let ring: HTMLDivElement | undefined = $state();
  let owner: number | null = null;
  let base: Point = { x: 0, y: 0 };
  let radius = 1;
  let cur: StickOut = NONE;

  let down = $state(false);
  let knob = $state<Point>({ x: 0, y: 0 });
  let basePos = $state<Point | null>(null);

  // emit only when the digital output changes
  function setOut(next: StickOut): void {
    if (next.left === cur.left && next.right === cur.right && next.up === cur.up && next.down === cur.down) return;
    cur = next;
    onchange(next);
  }

  function track(p: Point): void {
    const r = trackFloating(base, p, radius);
    base = r.base;
    knob = r.offset;
    basePos = { ...base };
    setOut(digitize(knob.x / radius, -knob.y / radius, cur));
  }

  function onDown(e: PointerEvent): void {
    if (owner !== null) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    owner = e.pointerId;
    radius = Math.max((ring ?? el).getBoundingClientRect().width / 2, 1);
    const p = toContent(e.clientX, e.clientY, isRotated(), window.innerWidth);
    base = p;
    down = true;
    track(p);
  }

  function onMove(e: PointerEvent): void {
    if (owner !== e.pointerId) return;
    track(toContent(e.clientX, e.clientY, isRotated(), window.innerWidth));
  }

  // one exit for every end: pointerup, pointercancel, lost capture, cancel() and destroy
  function end(): void {
    if (owner === null) return;
    owner = null;
    down = false;
    knob = { x: 0, y: 0 };
    basePos = null;
    setOut(NONE);
  }

  function onUp(e: PointerEvent): void {
    if (owner !== e.pointerId) return;
    end();
  }

  /** Drop the current touch and release every direction. Safe to call when idle. */
  export function cancel(): void {
    end();
  }

  function isRotated(): boolean {
    return window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
  }

  // unmount with a finger still down: release the directions once, without touching state
  onDestroy(() => {
    if (owner === null) return;
    owner = null;
    if (cur.left || cur.right || cur.up || cur.down) { cur = NONE; onchange(NONE); }
  });

  const stop = (e: Event) => e.preventDefault();
</script>

<div
  class="hit"
  role="presentation"
  aria-hidden="true"
  onpointerdown={onDown}
  onpointermove={onMove}
  onpointerup={onUp}
  onpointercancel={onUp}
  onlostpointercapture={onUp}
  oncontextmenu={stop}
></div>
<div
  bind:this={ring}
  class="ring"
  class:lit={down}
  class:idle={!down}
  aria-hidden="true"
  style:left={basePos ? `${basePos.x}px` : undefined}
  style:top={basePos ? `${basePos.y}px` : undefined}
>
  <div class="knob" style:transform="translate({knob.x}px, {knob.y}px)"></div>
</div>

<style>
  /* shared sizes: the ring follows the root height, so 568x320 through 932x430 never collide */
  .hit,
  .ring {
    --ring: clamp(110px, 38cqh, 165px);
    --knob: calc(var(--ring) * 0.45);
    --ml: calc(clamp(8px, 3cqh, 14px) + var(--sa-l));
    --mb: calc(clamp(8px, 3cqh, 14px) + var(--sa-b));
  }

  /* hit zone: left 45 %, below the HUD panels (they end at about 149 px) */
  .hit {
    position: absolute;
    left: 0;
    top: clamp(156px, 49cqh, 180px);
    bottom: 0;
    width: 45%;
    pointer-events: auto;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  /* margin = minus half the ring, so left/top are the ring centre */
  .ring {
    position: absolute;
    width: var(--ring);
    height: var(--ring);
    margin: calc(var(--ring) / -2);
    box-sizing: border-box;
    border-radius: 50%;
    border: 2px solid rgba(244, 238, 220, 0.85);
    background: rgba(12, 6, 16, 0.42);
    box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    transition: border-color 0.08s, box-shadow 0.08s, background 0.08s, opacity 0.2s;
  }

  /* idle: a faint hint ring at bottom-left, where the thumb usually rests */
  .ring.idle {
    opacity: 0.35;
    left: calc(var(--ml) + var(--ring) / 2);
    top: calc(100cqh - var(--mb) - var(--ring) / 2);
  }

  /* held: the fill is clearly more transparent so the hero stays visible behind it */
  .ring.lit {
    border-color: #fff8e6;
    box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.35), 0 0 14px 2px rgba(255, 240, 200, 0.45);
    background: rgba(12, 6, 16, 0.22);
  }

  .knob {
    position: absolute;
    left: 50%;
    top: 50%;
    width: var(--knob);
    height: var(--knob);
    margin: calc(var(--knob) / -2);
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #fffdf2, #f4eedc 45%, #c9bfa2 100%);
    border: 2px solid #120812;
    box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.2), 0 2px 0 #120812;
    opacity: 0.8;
    pointer-events: none;
  }

  .ring.lit .knob { opacity: 0.85; }

  /* controls stay hidden for fine pointers, as the button layer is */
  @media (pointer: fine) {
    .hit,
    .ring { display: none; }
  }
</style>
