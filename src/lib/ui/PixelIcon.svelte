<script lang="ts">
  import { Pix } from '../game/render/pixel/pix.js';

  // Draws a Pix from a builder onto a canvas. Redraws only when the builder or scale changes.
  let {
    build,
    scale = 2,
    label = '',
  }: { build: () => Pix; scale?: number; label?: string } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();

  $effect(() => {
    if (!canvas) return;
    const p = build();
    canvas.width = p.w;
    canvas.height = p.h;
    canvas.style.width = `${p.w * scale}px`;
    canvas.style.height = `${p.h * scale}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
  });
</script>

<canvas
  bind:this={canvas}
  class="pixel-icon"
  role={label ? 'img' : 'presentation'}
  aria-label={label || undefined}
></canvas>

<style>
  .pixel-icon {
    display: block;
    image-rendering: pixelated;
  }
</style>
