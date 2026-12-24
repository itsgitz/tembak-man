<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { gameState } from '$lib/game/state.svelte.js';
  import { createScene } from '$lib/game/render/scene.js';
  import { createRenderer } from '$lib/game/render/renderer.js';
  import { createGame } from '$lib/game/game.js';
  import { createAudioEngine } from '$lib/game/audio/sfx.js';
  import type { GameInstance } from '$lib/game/game.js';
  import type { SceneContext } from '$lib/game/render/scene.js';
  import type { Renderer } from '$lib/game/render/renderer.js';
  import type { AudioEngine } from '$lib/game/audio/sfx.js';
  import type { Entity } from '$lib/game/types.js';
  import { getTitleArt, ART_W, ART_H } from '$lib/ui/title-art.js';
  import { helmetIcon, speakerIcon } from '$lib/ui/icons.js';
  import PixelText from '$lib/ui/PixelText.svelte';
  import PixelIcon from '$lib/ui/PixelIcon.svelte';

  let container: HTMLDivElement;
  let artCanvas: HTMLCanvasElement | undefined = $state();
  let game: GameInstance | null = null;
  let sceneCtx: SceneContext | null = null;
  let renderer: Renderer | null = null;
  let audio: AudioEngine | null = null;

  let unsubBus: (() => void) | null = null;
  let muted = $state(false);
  let flashOpacity = $state(0);

  const STAGE_THEMES = ['jungle', 'industrial'] as const;
  const SEGMENTS = 20;

  // music + stage theme follow screen state; a new stage starts with no meshes left from the last one
  $effect(() => {
    if (gameState.screen === 'playing') {
      const theme = STAGE_THEMES[gameState.stageIndex] ?? 'jungle';
      audio?.startMusic(theme);
      renderer?.setStageTheme(theme);
      renderer?.resetScene();
    } else {
      audio?.stopMusic();
    }
  });

  // title key art: the frame is baked once (getTitleArt caches it); the menu only copies pixels.
  // Portrait fills above/below the art with the art's own top and bottom colours.
  let skyFill = $state('#2a1838');
  let groundFill = $state('#3a4250');
  $effect(() => {
    if (gameState.screen !== 'menu' || !artCanvas) return;
    const ctx = artCanvas.getContext('2d');
    if (!ctx) return;
    const art = getTitleArt();
    artCanvas.width = ART_W;
    artCanvas.height = ART_H;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(art.data), ART_W, ART_H), 0, 0);
    const rgbAt = (y: number) => {
      const i = (y * ART_W + ART_W / 2) * 4;
      return `rgb(${art.data[i]}, ${art.data[i + 1]}, ${art.data[i + 2]})`;
    };
    skyFill = rgbAt(0);
    groundFill = rgbAt(ART_H - 1);
  });

  function toggleMute() {
    muted = !muted;
    audio?.setMuted(muted);
    localStorage.setItem('sfx-muted', muted ? '1' : '0');
  }

  function startGame() {
    if (!sceneCtx || !renderer) return;
    const r = renderer;
    const a = audio!;
    a.resume(); // satisfy autoplay policy on first user gesture
    const g = createGame(container, (entities: Entity[], alpha: number, cameraX: number) => {
      r.syncEntities(entities);
      r.renderFrame(entities, alpha, cameraX);
      a.setCameraX(cameraX);
    });
    g.setHalfView(sceneCtx.getHalfWidth());
    // subscribe to event bus: wire FX + audio
    unsubBus?.();
    unsubBus = g.subscribe((event) => {
      if (event.type === 'explosion') { r.triggerFX(event.x, event.y, event.kind); r.shake(0.3, 150); }
      // enemy-death burst handled by renderer's death animation queue
      if (event.type === 'shoot') r.triggerMuzzleSmoke(event.x, event.y);
      if (event.type === 'player-hit') {
        r.shake(0.5, 200);
        flashOpacity = 0.45;
        setTimeout(() => { flashOpacity = 0; }, 50);
      }
      if (event.type === 'boss-phase') { r.shake(0.8, 350); a.setMusicIntensity('boss'); }
      a.play(event);
    });
    game = g;
    g.start();
  }

  function handleRestart() {
    game?.stop();
    game = null;
    startGame();
  }

  function handleResume() {
    startGame();
  }

  onMount(() => {
    sceneCtx = createScene(container);
    renderer = createRenderer(sceneCtx);
    audio = createAudioEngine();
    muted = localStorage.getItem('sfx-muted') === '1';
    audio.setMuted(muted);

    const handleResize = () => {
      if (!container || !sceneCtx) return;
      sceneCtx.resize(container.clientWidth, container.clientHeight);
      game?.setHalfView(sceneCtx.getHalfWidth());
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  });

  onDestroy(() => {
    unsubBus?.();
    game?.stop();
    audio?.dispose();
    renderer?.dispose();
    sceneCtx?.dispose();
  });

  // Touch button handlers
  function touchPress(action: 'left' | 'right' | 'up' | 'jump' | 'shoot' | 'grenade') {
    if (!game) return;
    const actions = game.getActions();
    actions[action] = true;
  }

  function touchRelease(action: 'left' | 'right' | 'up' | 'shoot') {
    if (!game) return;
    const actions = game.getActions();
    actions[action] = false;
  }

  const buildHelmet = () => helmetIcon();
  const buildSpeakerOn = () => speakerIcon(false);
  const buildSpeakerOff = () => speakerIcon(true);
  const pad7 = (n: number) => n.toString().padStart(7, '0');
</script>

<div class="root">
  <div class="canvas-container" bind:this={container}></div>
  <div class="damage-flash" style:opacity={flashOpacity}></div>

  <!-- HUD -->
  {#if gameState.screen === 'playing'}
    <div class="hud">
      <div class="hud-left">
        <PixelText text="SCORE {pad7(gameState.score)}" scale={2} />
        <PixelText text="HI {pad7(gameState.hiScore)}" color={0xffffff} scale={2} />
      </div>
      <div class="hud-center">
        {#if gameState.bossHpMax > 0}
          <div class="boss-bar-wrap">
            <span class="boss-label">BOSS</span>
            <div class="boss-bar" role="meter" aria-label="Boss health" aria-valuemin="0" aria-valuemax={gameState.bossHpMax} aria-valuenow={gameState.bossHp}>
              {#each Array(SEGMENTS) as _, i (i)}
                <span class="seg" class:on={(i + 1) / SEGMENTS <= gameState.bossHp / gameState.bossHpMax}></span>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      <div class="hud-right">
        <div class="lives">
          <PixelIcon build={buildHelmet} scale={2} label="Lives" />
          <PixelText text="X{Math.max(0, gameState.lives)}" color={0xffffff} scale={2} />
        </div>
        <PixelText text="STAGE {gameState.stageIndex + 1}" color={0xbfe8ff} scale={2} />
        <button class="mute-btn" onclick={toggleMute} aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted} title="Toggle sound">
          <PixelIcon build={muted ? buildSpeakerOff : buildSpeakerOn} scale={3} />
        </button>
      </div>
    </div>

    <!-- Touch controls -->
    <div class="touch-controls">
      <div class="dpad">
        <button
          class="btn dpad-aim"
          aria-label="Aim up (hold)"
          ontouchstart={() => touchPress('up')}
          ontouchend={() => touchRelease('up')}
          ontouchcancel={() => touchRelease('up')}
        >AIM</button>
        <button
          class="btn dpad-left"
          aria-label="Left"
          ontouchstart={() => touchPress('left')}
          ontouchend={() => touchRelease('left')}
          ontouchcancel={() => touchRelease('left')}
        >◄</button>
        <button
          class="btn dpad-right"
          aria-label="Right"
          ontouchstart={() => touchPress('right')}
          ontouchend={() => touchRelease('right')}
          ontouchcancel={() => touchRelease('right')}
        >►</button>
        <button
          class="btn dpad-jump"
          aria-label="Jump"
          ontouchstart={() => touchPress('jump')}
          ontouchend={() => {}}
        >▲</button>
      </div>
      <div class="action-btns">
        <button
          class="btn btn-grenade"
          aria-label="Grenade"
          ontouchstart={() => touchPress('grenade')}
          ontouchend={() => {}}
        >G</button>
        <button
          class="btn btn-shoot"
          aria-label="Shoot"
          ontouchstart={() => touchPress('shoot')}
          ontouchend={() => touchRelease('shoot')}
        >S</button>
      </div>
    </div>
  {/if}

  <!-- Menu screen: 480x270 baked frame; covers landscape, fills portrait with the art's own colours -->
  {#if gameState.screen === 'menu'}
    <div class="title-screen" style:--sky={skyFill} style:--ground={groundFill}>
      <div class="fill fill-top" aria-hidden="true"></div>
      <div class="title-stage">
        <canvas class="title-art" bind:this={artCanvas} aria-hidden="true"></canvas>
        <div class="scan" aria-hidden="true"></div>
        <h1 class="sr-only">METAL SLUG PWA</h1>
      </div>
      <div class="fill fill-bottom"></div>
      {#if gameState.hiScore > 0}
        <p class="hi-score">HI-SCORE {pad7(gameState.hiScore)}</p>
      {/if}
      <button class="start-btn blink" onclick={startGame}>START GAME</button>
      <ul class="keys" aria-label="Controls">
        <li><kbd>←→</kbd>/<kbd>A D</kbd> move</li>
        <li><kbd>↑</kbd>/<kbd>W</kbd> aim up</li>
        <li><kbd>SPACE</kbd> jump</li>
        <li><kbd>Z</kbd>/<kbd>X</kbd> shoot</li>
        <li><kbd>C</kbd> grenade</li>
      </ul>
    </div>
  {/if}

  <!-- Stage clear -->
  {#if gameState.screen === 'stage-clear'}
    <div class="overlay overlay--clear overlay--delayed">
      <PixelText text="STAGE CLEAR!" color={0xb8ff8a} scale={3} />
      <PixelText text="SCORE {pad7(gameState.score)}" color={0xffffff} scale={2} />
      <p class="lives-line">Lives remaining: {gameState.lives}</p>
    </div>
  {/if}

  <!-- Game over -->
  {#if gameState.screen === 'game-over'}
    <div class="overlay overlay--over">
      <PixelText text="GAME OVER" color={0xff6a4a} scale={3} />
      <PixelText text="FINAL SCORE {pad7(gameState.score)}" color={0xffffff} scale={2} />
      <button class="start-btn" onclick={handleRestart}>TRY AGAIN</button>
    </div>
  {/if}

  <!-- Victory -->
  {#if gameState.screen === 'victory'}
    <div class="overlay overlay--victory overlay--delayed">
      <PixelText text="MISSION COMPLETE!" color={0xffe060} scale={3} />
      <PixelText text="SCORE {pad7(gameState.score)}" color={0xffffff} scale={2} />
      <PixelText text="HI-SCORE {pad7(gameState.hiScore)}" color={0xffb050} scale={2} />
      <button class="start-btn" onclick={handleRestart}>PLAY AGAIN</button>
    </div>
  {/if}
</div>

<style>
  :global(body) {
    margin: 0;
    background: #1a0e1c;
  }

  .root {
    position: fixed;
    inset: 0;
    background: #1a0e1c;
    overflow: hidden;
    font-family: 'Courier New', monospace;
    --gold: #ffe060;
    --steel: #b4bccb;
    --ink: #120812;
  }

  .canvas-container {
    position: absolute;
    inset: 0;
  }

  .canvas-container :global(canvas) {
    display: block;
    width: 100% !important;
    height: 100% !important;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .damage-flash {
    position: absolute;
    inset: 0;
    background: #ff2222;
    pointer-events: none;
    z-index: 9;
    transition: opacity 0.3s ease-out;
  }

  /* HUD */
  .hud {
    position: absolute;
    top: 0; left: 0; right: 0;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 8px 12px;
    pointer-events: none;
    z-index: 10;
  }

  /* arcade panel behind each HUD group: dark, semi-opaque, thin metal rim */
  .hud-left, .hud-right {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 8px;
    background: rgba(12, 6, 16, 0.6);
    border: 2px solid var(--ink);
    box-shadow: inset 0 0 0 1px rgba(180, 188, 203, 0.35), 0 2px 0 var(--ink);
  }

  .hud-right {
    align-items: flex-end;
  }

  .lives {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .mute-btn {
    background: #241a2e;
    border: 2px solid var(--ink);
    box-shadow: inset 0 0 0 1px #7a6a8a, 0 2px 0 var(--ink);
    padding: 6px;
    cursor: pointer;
    pointer-events: all;
    min-width: 48px;
    min-height: 48px;
    display: grid;
    place-items: center;
  }

  .boss-bar-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .boss-label {
    font-size: 12px;
    font-weight: bold;
    color: #fff;
    text-shadow: 1px 1px 0 var(--ink), -1px -1px 0 var(--ink);
  }

  /* segmented boss bar in a riveted metal frame */
  .boss-bar {
    display: flex;
    gap: 2px;
    padding: 3px;
    background: linear-gradient(#e6ecf2, #7c8498 50%, #2a2c44);
    border: 2px solid var(--ink);
    box-shadow: inset 0 -2px 0 #2a2c44;
  }

  .seg {
    width: 8px;
    height: 12px;
    background: #3a1a28;
    border: 1px solid var(--ink);
  }

  .seg.on {
    background: linear-gradient(#ffe060, #ff8a2a 60%, #d8302a);
  }

  /* Touch controls: chunky arcade buttons, at least 48px */
  .touch-controls {
    position: absolute;
    bottom: 16px;
    left: 0; right: 0;
    display: flex;
    justify-content: space-between;
    padding: 0 16px;
    pointer-events: none;
    z-index: 10;
  }

  @media (pointer: fine) {
    .touch-controls { display: none; }
  }

  /* left cluster: AIM above, LEFT and RIGHT on one row, JUMP below the centre. Grid cells never overlap. */
  .dpad {
    display: grid;
    grid-template-columns: repeat(3, var(--btn));
    grid-template-rows: repeat(3, var(--btn));
    gap: var(--gap);
    --btn: 64px;
    --gap: 4px;
    pointer-events: all;
  }

  .action-btns {
    display: flex;
    gap: 14px;
    align-items: flex-end;
    pointer-events: all;
  }

  .btn {
    width: 64px;
    height: 64px;
    min-width: 48px;
    min-height: 48px;
    border: 3px solid var(--ink);
    border-radius: 6px;
    background: linear-gradient(#f4eedc, #b8ae94 55%, #7a6a52);
    color: var(--ink);
    font: bold 22px 'Courier New', monospace;
    box-shadow: inset 0 -4px 0 rgba(0,0,0,0.25), 0 4px 0 var(--ink);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    touch-action: none;
  }

  /* idle at 55% so the hero stays visible behind the buttons; full strength while pressed */
  .btn {
    opacity: 0.55;
    transition: opacity 0.08s;
  }

  .btn:active {
    opacity: 1;
    transform: translateY(3px);
    box-shadow: inset 0 -2px 0 rgba(0,0,0,0.25), 0 1px 0 var(--ink);
  }

  .dpad-aim { grid-column: 2; grid-row: 1; }
  .dpad-left { grid-column: 1; grid-row: 2; }
  .dpad-right { grid-column: 3; grid-row: 2; }
  .dpad-jump { grid-column: 2; grid-row: 3; }

  .btn-shoot { background: linear-gradient(#ff8a6a, #d8302a 55%, #7a1420); color: #fff; }
  .btn-grenade { background: linear-gradient(#9ad0ff, #2a6ad8 55%, #1a3a7a); color: #fff; }

  /* Title screen. Landscape: the 16:9 frame covers the viewport (no letterbox). Excess width is
     cropped 25% left / 75% right; excess height is cropped at the bottom so the logo stays whole. */
  .title-screen {
    position: absolute;
    inset: 0;
    z-index: 20;
    background: var(--ground, #3a4250);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .fill {
    display: none;
  }

  .title-stage {
    --w: max(100vw, calc(100vh * 16 / 9));
    position: absolute;
    width: var(--w);
    height: calc(var(--w) * 9 / 16);
    left: calc((100vw - var(--w)) * 0.25);
    top: 0;
    overflow: hidden;
  }

  .title-art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }

  /* Portrait: art at full width (contain); sky colour above it, ground colour below it */
  @media (orientation: portrait) {
    .title-screen { position: fixed; }
    .title-stage {
      position: relative;
      left: 0;
      top: 0;
      --w: 100vw;
      flex: none;
    }
    .fill { display: block; flex: 1 1 0; position: relative; }
    .fill-top { background: var(--sky, #2a1838); }
    .fill-bottom { background: var(--ground, #3a4250); }
  }

  /* hint bar: one row, semi-opaque, at the bottom edge */
  .keys {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 34px;
    margin: 0;
    padding: 0 8px;
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: nowrap;
    gap: 14px;
    background: rgba(12, 6, 16, 0.72);
    font-size: 0.75rem;
    color: #ffe9c0;
    box-sizing: border-box;
    white-space: nowrap;
  }

  .keys li {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  /* HI-SCORE sits in a dark arcade panel, top-right of the menu */
  .hi-score {
    position: absolute;
    top: 8px;
    right: 12px;
    margin: 0;
    padding: 4px 8px;
    background: rgba(12, 6, 16, 0.72);
    color: var(--gold);
    font: bold 0.8rem 'Courier New', monospace;
    white-space: nowrap;
    text-shadow: 1px 1px 0 var(--ink);
  }

  kbd {
    display: inline-block;
    min-width: 24px;
    padding: 2px 6px;
    font: bold 0.75rem 'Courier New', monospace;
    color: var(--ink);
    background: linear-gradient(#f4eedc, #c8bca0);
    border: 2px solid var(--ink);
    border-radius: 3px;
    box-shadow: 0 2px 0 var(--ink);
    text-align: center;
  }

  /* START sits lower centre, directly above the hint bar */
  .title-screen > .start-btn {
    position: absolute;
    left: 50%;
    bottom: 44px;
    transform: translateX(-50%);
    font-size: clamp(1rem, 2.6vh, 1.4rem);
    padding: 10px 28px;
    white-space: nowrap;
    z-index: 2;
  }

  .title-screen > .start-btn:hover { transform: translateX(-50%) translateY(-2px); }
  .title-screen > .start-btn:active { transform: translateX(-50%) translateY(3px); }

  .scan {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      repeating-linear-gradient(to bottom, rgba(0,0,0,0.0) 0 2px, rgba(0,0,0,0.12) 2px 3px),
      radial-gradient(ellipse at center, transparent 60%, rgba(0,0,0,0.45) 100%);
  }

  .start-btn {
    min-height: 48px;
    padding: 12px 36px;
    font: bold clamp(1rem, 3vh, 1.25rem) 'Courier New', monospace;
    letter-spacing: 0.12em;
    background: linear-gradient(#fff3a0, var(--gold) 55%, #c8801a);
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 4px;
    box-shadow: inset 0 -4px 0 rgba(0,0,0,0.25), 0 5px 0 var(--ink);
    cursor: pointer;
    transition: transform 0.08s;
  }

  .start-btn:hover { transform: translateY(-2px); }
  .start-btn:active { transform: translateY(3px); box-shadow: 0 2px 0 var(--ink); }

  /* PRESS START style blink; off under prefers-reduced-motion */
  .blink {
    animation: blink 1s steps(2, start) infinite;
  }

  @keyframes blink {
    to { visibility: hidden; }
  }

  @media (prefers-reduced-motion: reduce) {
    .blink { animation: none; }
    .start-btn { transition: none; }
  }

  .lives-line {
    margin: 0;
    font-size: 0.9rem;
    color: #ffe9c0;
    text-shadow: 1px 1px 0 var(--ink);
  }

  /* Overlays */
  .overlay {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(8px, 2vh, 16px);
    background: rgba(12, 6, 16, 0.72);
    color: white;
    text-align: center;
    z-index: 20;
    padding: 12px;
    box-sizing: border-box;
  }

  .overlay--clear { background: rgba(10, 40, 14, 0.82); }
  .overlay--over { background: rgba(40, 6, 10, 0.86); }
  .overlay--victory { background: rgba(24, 8, 40, 0.9); }

  /* Stage clear and victory wait 1.3 s so the boss death animation plays first.
     Reduced motion: no fade, the overlay still appears at the same delay. */
  .overlay--delayed { animation: overlay-in 0.35s ease-out 1.3s both; }
  @keyframes overlay-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .overlay--delayed { animation: overlay-in 0.001s linear 1.3s both; }
  }

  /* Landscape phones: compact spacing so the text and buttons fit */
  /* touch devices have no keyboard: the key hints would only sit on top of the art */
  @media (pointer: coarse) {
    .keys { display: none; }
  }

  @media (max-height: 500px) {
    .overlay { gap: 6px; }
    .title-screen > .start-btn { font-size: 0.95rem; padding: 6px 18px; bottom: 40px; }
    .keys { font-size: 0.7rem; }
    .dpad { --btn: 56px; --gap: 4px; }
    .btn { width: 56px; height: 56px; }
  }
</style>
