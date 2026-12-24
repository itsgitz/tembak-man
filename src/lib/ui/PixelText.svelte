<script lang="ts">
  import { Pix } from '../game/render/pixel/pix.js';
  import { drawText, textWidth, GLYPH_H } from './pixel-font.js';

  // Draws a string with the 3x5 pixel font onto a canvas. Redraws only when props change.
  // Every glyph gets a full 1 px outline (all eight neighbours), so it reads over bright art.
  let {
    text,
    color = 0xfff0a0,
    outline = 0x120812,
    scale = 2,
  }: { text: string; color?: number; outline?: number; scale?: number } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  const PAD = 1;
  const pw = $derived(textWidth(text) + PAD * 2 + 2);
  const ph = $derived(GLYPH_H + PAD * 2 + 2);

  $effect(() => {
    if (!canvas) return;
    const w = pw;
    const h = ph;
    const p = new Pix(w, h);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        drawText(p, text, PAD + 1 + dx, PAD + 1 + dy, outline);
      }
    }
    drawText(p, text, PAD + 1, PAD + 1, color);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), w, h), 0, 0);
  });
</script>

<canvas
  bind:this={canvas}
  class="pixel-text"
  aria-label={text}
  style:width="{pw * scale}px"
  style:height="{ph * scale}px"
></canvas>

<style>
  .pixel-text {
    display: block;
    image-rendering: pixelated;
  }
</style>
