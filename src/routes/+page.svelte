<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { gameState, setScreen } from '$lib/game/state.svelte.js';
  import { createScene } from '$lib/game/render/scene.js';
  import { createRenderer } from '$lib/game/render/renderer.js';
  import { createGame } from '$lib/game/game.js';
  import { STAGES } from '$lib/game/stages/index.js';
  import { Scoring } from '$lib/game/systems/scoring.js';
  import { buildPrewarmTasks, bakeHero, prewarmStartCount } from '$lib/game/render/prewarm.js';
  import { DEFAULT_HERO, readStoredHero, writeStoredHero, type HeroId } from '$lib/game/heroes.js';
  import HeroSelect from '$lib/ui/HeroSelect.svelte';
  import ScoreEntry from '$lib/ui/ScoreEntry.svelte';
  import ScoreBoard from '$lib/ui/ScoreBoard.svelte';
  import type { ScoreEntry as ScoreRow } from '$lib/scores/rules.js';
  import { sendScore, readStoredName, writeStoredName, randomRunKey, type SendResult } from '$lib/scores/client.js';
  import { createAudioEngine } from '$lib/game/audio/sfx.js';
  import type { GameInstance } from '$lib/game/game.js';
  import type { SceneContext } from '$lib/game/render/scene.js';
  import type { Renderer } from '$lib/game/render/renderer.js';
  import type { AudioEngine } from '$lib/game/audio/sfx.js';
  import type { Entity } from '$lib/game/types.js';
  import { getTitleArt, ART_W, ART_H } from '$lib/ui/title-art.js';
  import { heroFaceIcon, grenadeIcon, shellIcon, speakerIcon, pauseIcon, jumpIcon, bulletIcon, weaponIcon, infinityIcon } from '$lib/ui/icons.js';
  import { VEHICLE_NAME } from '$lib/game/entities/vehicle.js';
  import { WEAPONS, isLowAmmo } from '$lib/game/weapons.js';
  import PixelText from '$lib/ui/PixelText.svelte';
  import PixelIcon from '$lib/ui/PixelIcon.svelte';
  import FloatingStick from '$lib/ui/touch/FloatingStick.svelte';
  import { NONE, type StickOut } from '$lib/ui/touch/stick.js';
  import { createHaptics, canVibrate, readVibration, writeVibration, createTapClickGuard, type Haptics } from '$lib/ui/haptics.js';

  type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'shoot' | 'grenade';
  const ACTIONS: Action[] = ['left', 'right', 'up', 'down', 'jump', 'shoot', 'grenade'];
  const STICK_ACTIONS = ['left', 'right', 'up', 'down'] as const;

  let container: HTMLDivElement;
  let artCanvas: HTMLCanvasElement | undefined = $state();
  let game: GameInstance | null = null;
  let sceneCtx: SceneContext | null = null;
  let renderer: Renderer | null = null;
  let audio: AudioEngine | null = null;
  let haptics: Haptics | null = null;

  let unsubBus: (() => void) | null = null;
  let muted = $state(false);
  let flashOpacity = $state(0);
  let vibrationOn = $state(true);
  let vibrationSupported = $state(false);
  const vibrationTapGuard = createTapClickGuard(() => performance.now());
  // touch icon zoom: 4 on roots 370 px high and taller (buttons 64 px and up), else 3
  let iconScale = $state(3);
  // coarse pointer (touch phone or tablet): the title is tappable and the touch buttons show
  let touchMode = $state(false);
  // the hero for the current run; TRY AGAIN keeps it, CHANGE HERO picks another
  let chosenHero = $state<HeroId>(DEFAULT_HERO);
  // counts each run start, so a restart from the same screen (pause, game over) reruns the run effect
  let runId = $state(0);
  // local overlays above the title and end screens; the game screen stays unchanged
  let panel = $state<'none' | 'send' | 'scores'>('none');
  let runKey = '';
  let runSent = $state(false);
  let sendData = $state<{ runKey: string; score: number; hero: HeroId; stage: 1 | 2 | 3; won: boolean } | null>(null);
  let sendInitialName = $state<string | null>(null);
  let boardData = $state<{ top: ScoreRow[]; rank: number | null } | null>(null);

  const SEGMENTS = 20;

  // touch holds end when the HUD leaves the screen (stage clear, game over): the controls unmount before
  // their fingers lift, so the release never arrives and a stale hold count would block the next press
  $effect(() => {
    if (gameState.screen !== 'playing') resetTouch();
  });

  // music + stage theme follow screen state; a new stage starts with no meshes left from the last one
  // reads runId (not paused): a pause or continue must not restart the music or reset the scene
  $effect(() => {
    void runId;
    if (gameState.screen === 'playing') {
      const theme = STAGES[gameState.stageIndex]?.theme ?? 'jungle';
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

  // ---- prewarm: one task per idle slot while the menu shows; START runs only the stage-1 essentials ----
  let prewarmList: (() => void)[] = [];
  let prewarmNext = 0;
  let cancelIdle: (() => void) | null = null;

  function prewarmOne(): void {
    if (prewarmNext >= prewarmList.length) return;
    const run = () => {
      cancelIdle = null;
      const task = prewarmList[prewarmNext++];
      try { task(); } catch (err) { console.warn('prewarm task failed', err); }
      prewarmOne();
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run);
      cancelIdle = () => window.cancelIdleCallback(id);
    } else {
      const id = globalThis.setTimeout(run, 50);
      cancelIdle = () => globalThis.clearTimeout(id);
    }
  }

  // START runs only the first-frame tasks. Every other task keeps running one per idle slot.
  function flushPrewarm(): void {
    while (prewarmNext < prewarmStartCount && prewarmNext < prewarmList.length) {
      const task = prewarmList[prewarmNext++];
      try { task(); } catch (err) { console.warn('prewarm task failed', err); }
    }
  }

  // ---- fullscreen + landscape lock: best effort on touch, never blocks the game start ----
  function requestLandscape(): void {
    const lock = () => {
      try {
        const orientation = screen.orientation as unknown as { lock?: (o: string) => Promise<void> } | undefined;
        orientation?.lock?.('landscape')?.catch?.(() => {});
      } catch { /* unsupported (iPhone Safari) */ }
    };
    try {
      const pending = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      if (pending && typeof pending.then === 'function') pending.then(lock, lock);
      else lock();
    } catch {
      lock();
    }
  }

  // ---- touch input: one owner per pointer, one hold count per action ----
  const activePointers = new Set<number>();
  const owners = new Map<number, Action>();
  const holdCount: Record<Action, number> = { left: 0, right: 0, up: 0, down: 0, jump: 0, shoot: 0, grenade: 0 };
  let pressed = $state<Record<Action, boolean>>({ left: false, right: false, up: false, down: false, jump: false, shoot: false, grenade: false });

  function press(a: Action): void {
    const shellsLeft = gameState.vehicle ? gameState.vehicle.shells : gameState.grenades;
    if (a === 'grenade' && shellsLeft <= 0) return; // empty: the button looks disabled
    holdCount[a]++;
    if (holdCount[a] === 1) {
      pressed[a] = true;
      if (game) game.getActions()[a] = true;
    }
  }

  // jump and grenade are one-shot edges: the sim clears them after it reads them, so a release must
  // not clear them (a tap that starts and ends between two ticks would be lost)
  const HELD: Action[] = ['left', 'right', 'up', 'down', 'shoot'];

  function release(a: Action): void {
    if (holdCount[a] === 0) return;
    holdCount[a]--;
    if (holdCount[a] === 0) {
      pressed[a] = false;
      if (game && HELD.includes(a)) game.getActions()[a] = false;
    }
  }

  // the floating stick drives left, right, up and down through the same hold counts as the buttons
  let stick = $state<{ cancel(): void } | undefined>();
  let stickOut: StickOut = NONE;
  function onStick(out: StickOut): void {
    for (const a of STICK_ACTIONS) {
      if (out[a] === stickOut[a]) continue;
      if (out[a]) press(a); else release(a);
    }
    stickOut = out;
  }

  // a finger moves from one button to another: the old action releases, the new one presses
  function setOwner(id: number, next: Action | null): void {
    const prev = owners.get(id) ?? null;
    if (prev === next) return;
    if (prev) { owners.delete(id); release(prev); }
    if (next) { owners.set(id, next); press(next); }
  }

  function actionAt(x: number, y: number): Action | null {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-action]');
    return (hit?.dataset.action as Action | undefined) ?? null;
  }

  function touchDown(e: PointerEvent): void {
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    activePointers.add(e.pointerId);
    setOwner(e.pointerId, actionAt(e.clientX, e.clientY));
  }

  function touchMove(e: PointerEvent): void {
    if (!activePointers.has(e.pointerId)) return;
    setOwner(e.pointerId, actionAt(e.clientX, e.clientY));
  }

  function touchUp(e: PointerEvent): void {
    activePointers.delete(e.pointerId);
    setOwner(e.pointerId, null);
  }

  // drop every touch hold: rotation, tab hidden, or any lost input
  function resetTouch(): void {
    stick?.cancel(); // may release stick directions; the counts are zeroed below anyway
    stickOut = NONE;
    activePointers.clear();
    owners.clear();
    for (const a of ACTIONS) { holdCount[a] = 0; pressed[a] = false; }
    if (game) {
      game.releaseAll();
      const acts = game.getActions();
      acts.jump = false;
      acts.grenade = false;
    }
  }

  // pause: the game freezes and the audio clock stops. Keys and touch holds are dropped on pause and on continue.
  function pauseGame() {
    game?.pause();
    if (!gameState.paused) return;
    audio?.pause();
    resetTouch();
    haptics?.stop();
  }

  function continueGame() {
    resetTouch();
    audio?.resume();
    game?.resume();
  }

  // Escape or P toggles pause during a run. Other screens keep their own keys (HeroSelect uses Escape).
  function onKeyDown(e: KeyboardEvent) {
    if (panel !== 'none') return;
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key !== 'Escape' && e.key !== 'p' && e.key !== 'P') return;
    if (gameState.screen !== 'playing' && gameState.screen !== 'stage-clear') return;
    if (gameState.paused) continueGame(); else pauseGame();
  }

  function restartFromPause() {
    if (gameState.paused) handleRestart(); // a tap can arrive twice: pointerup, then click
  }

  // Phones send `click` for the first finger only. With a thumb on the stick, a tap on a pause control
  // must act on pointerup. The click that can follow does nothing, because every action here runs once.
  function onTap(run: () => void) {
    return (e: PointerEvent & { currentTarget: HTMLElement }) => {
      if (e.pointerType !== 'touch') return;
      const over = document.elementFromPoint(e.clientX, e.clientY);
      if (e.currentTarget.contains(over)) run(); // a finger that slid off the button cancels
    };
  }

  // focus CONTINUE when the pause overlay opens, so Enter works
  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function toggleMute() {
    muted = !muted;
    audio?.setMuted(muted);
    localStorage.setItem('sfx-muted', muted ? '1' : '0');
  }

  function toggleVibration() {
    vibrationOn = !vibrationOn;
    haptics?.setEnabled(vibrationOn);
    writeVibration(localStorage, vibrationOn);
  }

  function vibrationTap() {
    vibrationTapGuard.markTouch();
    toggleVibration();
  }

  function vibrationClick() {
    if (vibrationTapGuard.shouldIgnoreClick()) return;
    toggleVibration();
  }

  // START (or a tap on the title, on touch) opens the hero choice. Fullscreen and landscape lock are
  // requested here, on the first tap. The guard makes a second tap on the title do nothing.
  function openSelect() {
    if (gameState.screen !== 'menu' || game) return;
    if (touchMode) requestLandscape();
    audio?.resume(); // satisfy autoplay policy on first user gesture
    setScreen('select');
  }

  function backToTitle() {
    setScreen('menu');
  }

  function openScores() {
    if (gameState.screen !== 'menu' || panel !== 'none') return;
    boardData = null;
    panel = 'scores';
  }

  function closePanel() {
    panel = 'none';
    boardData = null;
    sendData = null;
  }

  // The score, stage, won flag and hero are captured when the send panel opens.
  function openSend() {
    if (panel !== 'none' || runSent || gameState.score <= 0) return;
    if (gameState.screen !== 'game-over' && gameState.screen !== 'victory') return;
    const stage = Math.min(3, Math.max(1, gameState.stageIndex + 1)) as 1 | 2 | 3;
    sendData = {
      runKey,
      score: gameState.score,
      hero: chosenHero,
      stage,
      won: gameState.screen === 'victory',
    };
    sendInitialName = readStoredName(localStorage);
    panel = 'send';
  }

  async function submitScore(name: string): Promise<SendResult> {
    if (!sendData) return { ok: false, error: 'unavailable' };
    return sendScore(fetch, {
      runKey: sendData.runKey,
      name,
      score: sendData.score,
      hero: sendData.hero,
      stage: sendData.stage,
      won: sendData.won,
    });
  }

  function onScoreSent(result: { rank: number; top: ScoreRow[] }, name: string): void {
    writeStoredName(localStorage, name);
    runSent = true;
    boardData = { top: result.top, rank: result.rank };
    panel = 'scores';
  }

  // game over or victory: stop the run and show the hero choice
  function changeHero() {
    game?.stop();
    game = null;
    resetTouch();
    haptics?.stop();
    panel = 'none';
    boardData = null;
    sendData = null;
    setScreen('select');
  }

  // a choice from the selection screen (click, tap, Enter, Space or Z). Only one start ever runs.
  function startGame(hero: HeroId) {
    if (game || !sceneCtx || !renderer || !audio) return;
    if (touchMode) requestLandscape(); // the player can leave fullscreen between runs
    chosenHero = hero;
    runId++;
    runKey = randomRunKey();
    runSent = false;
    sendData = null;
    boardData = null;
    panel = 'none';
    writeStoredHero(localStorage, hero);
    resetTouch();
    bakeHero(hero); // the first frame needs this hero's sprite, even if it was not prewarmed
    flushPrewarm();
    const r = renderer;
    const a = audio;
    a.resume(); // satisfy autoplay policy on first user gesture
    const g = createGame(container, (entities: Entity[], alpha: number, cameraX: number, frameMs: number) => {
      r.syncEntities(entities);
      r.renderFrame(entities, alpha, cameraX, frameMs);
      a.setCameraX(cameraX);
    }, { hero });
    g.setHalfView(sceneCtx.getHalfWidth());
    // subscribe to event bus: wire FX + audio
    unsubBus?.();
    unsubBus = g.subscribe((event) => {
      if (event.type === 'explosion') { r.triggerFX(event.x, event.y, event.kind); r.shake(0.3, 150); }
      // enemy-death burst handled by renderer's death animation queue
      if (event.type === 'shoot' && WEAPONS[event.weapon ?? 'pistol'].smoke) r.triggerMuzzleSmoke(event.x, event.y);
      if (event.type === 'shield-hit') r.triggerSpark(event.x, event.y);
      if (event.type === 'player-hit') {
        r.shake(0.5, 200);
        flashOpacity = 0.45;
        setTimeout(() => { flashOpacity = 0; }, 50);
      }
      if (event.type === 'vehicle-hit') r.shake(0.2, 100);
      if (event.type === 'vehicle-destroyed') r.shake(0.8, 400);
      if (event.type === 'boss-phase') { r.shake(0.8, 350); a.setMusicIntensity('boss'); }
      if (event.type === 'mid-boss-start') { r.shake(0.6, 300); a.setMusicIntensity('boss'); }
      if (event.type === 'mid-boss-defeat') a.setMusicIntensity('normal');
      a.play(event);
      haptics?.play(event);
    });
    game = g;
    g.start();
  }

  function handleRestart() {
    game?.stop();
    game = null;
    resetTouch();
    haptics?.stop();
    startGame(chosenHero);
  }

  // resize the canvas to the layout size of the container (unaffected by the CSS rotation)
  function syncSize() {
    if (!sceneCtx || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    iconScale = h >= 370 ? 4 : 3;
    sceneCtx.resize(w, h);
    game?.setHalfView(sceneCtx.getHalfWidth());
    // a resize clears the canvas: while paused, draw the frozen frame once more
    if (gameState.paused && game && renderer) {
      renderer.syncEntities(game.getEntities());
      renderer.renderFrame(game.getEntities(), 1, game.getCameraX(), 0);
    }
  }

  onMount(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    touchMode = coarse;
    vibrationSupported = canVibrate(navigator, coarse);
    vibrationOn = readVibration(localStorage);
    haptics = createHaptics({
      vibrate: vibrationSupported ? navigator.vibrate.bind(navigator) : null,
      now: () => performance.now(),
      enabled: vibrationOn,
    });
    sceneCtx = createScene(container);
    renderer = createRenderer(sceneCtx);
    audio = createAudioEngine();
    // show the stored hi-score on the menu before the first start
    gameState.hiScore = new Scoring(3).loadHiScore();
    muted = localStorage.getItem('sfx-muted') === '1';
    audio.setMuted(muted);

    const ro = new ResizeObserver(() => syncSize());
    ro.observe(container);

    // rotation (portrait <-> landscape) and tab switches can swallow touch-end events
    const orientationQuery = window.matchMedia('(orientation: portrait)');
    const onOrientation = () => resetTouch();
    orientationQuery.addEventListener('change', onOrientation);
    // a hidden tab pauses the run; it waits for the player on return and never resumes by itself
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      resetTouch();
      pauseGame();
    };
    document.addEventListener('visibilitychange', onVisibility);

    chosenHero = readStoredHero(localStorage);
    prewarmList = buildPrewarmTasks(chosenHero);
    prewarmOne();

    return () => {
      ro.disconnect();
      orientationQuery.removeEventListener('change', onOrientation);
      document.removeEventListener('visibilitychange', onVisibility);
      cancelIdle?.();
    };
  });

  onDestroy(() => {
    unsubBus?.();
    game?.stop();
    audio?.dispose();
    renderer?.dispose();
    sceneCtx?.dispose();
  });

  const driving = $derived(gameState.vehicle !== null);
  const shellCount = $derived(gameState.vehicle ? gameState.vehicle.shells : gameState.grenades);
  const buildHero = () => heroFaceIcon(chosenHero);
  const buildGrenade = () => driving ? shellIcon() : grenadeIcon();
  const buildWeapon = () => weaponIcon(driving ? 'machinegun' : gameState.weapon);
  // unlimited ammo (the pistol or the tank machine gun) shows an infinity sign; limited ammo shows the count, red at 20 % of the start ammo or less
  const ammoLimited = $derived(!driving && Number.isFinite(gameState.ammo));
  const ammoLow = $derived(ammoLimited && isLowAmmo(gameState.weapon, gameState.ammo));
  const weaponLabel = $derived(
    driving
      ? 'Weapon MACHINE GUN, unlimited'
      : ammoLimited
        ? `Weapon ${WEAPONS[gameState.weapon].name}, ${gameState.ammo} rounds`
        : `Weapon ${WEAPONS[gameState.weapon].name}, unlimited`,
  );
  const grenadeLabel = $derived(driving ? `Cannon, ${shellCount} left` : `Grenade, ${shellCount} left`);
  const buildJump = () => jumpIcon();
  const buildBullet = () => bulletIcon();
  const buildSpeakerOn = () => speakerIcon(false);
  const buildSpeakerOff = () => speakerIcon(true);
  const buildPause = () => pauseIcon();
  const pad7 = (n: number) => n.toString().padStart(7, '0');
</script>

<svelte:window onkeydown={onKeyDown} />

<div class="root">
  <div class="canvas-container" bind:this={container}></div>
  <div class="damage-flash" style:opacity={flashOpacity}></div>

  <!-- HUD -->
  {#if gameState.screen === 'playing'}
    <div class="hud" inert={gameState.paused}>
      <div class="hud-left panel">
        <PixelText text="SCORE {pad7(gameState.score)}" scale={2} />
        <PixelText text="HI {pad7(gameState.hiScore)}" color={0xffffff} scale={2} />
        <div class="stage-row">
          <PixelText text="STAGE {gameState.stageIndex + 1}" color={0xbfe8ff} scale={2} />
          <div class="weapon" role="img" aria-label={weaponLabel} title="Weapon">
            <PixelIcon build={buildWeapon} scale={2} />
            {#if ammoLimited}
              <PixelText text={String(gameState.ammo)} color={ammoLow ? 0xff5a4a : 0xffffff} scale={2} />
            {:else}
              <PixelIcon build={infinityIcon} scale={2} />
            {/if}
          </div>
        </div>
        {#if gameState.vehicle}
          <div class="vehicle-row">
            <span class="vehicle-name">{VEHICLE_NAME}</span>
            <div class="vehicle-bar" role="meter" aria-label="Tank armour" aria-valuemin="0" aria-valuemax={gameState.vehicle.hpMax} aria-valuenow={gameState.vehicle.hp}>
              {#each Array(gameState.vehicle.hpMax) as _, i (i)}
                <span class="armour-seg" class:on={i < gameState.vehicle.hp}></span>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      <div class="hud-center">
        {#if gameState.bossHpMax > 0}
          <div class="boss-bar-wrap">
            <span class="boss-label">{gameState.bossName || 'BOSS'}</span>
            <div class="boss-bar" role="meter" aria-label="Boss health" aria-valuemin="0" aria-valuemax={gameState.bossHpMax} aria-valuenow={gameState.bossHp}>
              {#each Array(SEGMENTS) as _, i (i)}
                <span class="seg" class:on={(i + 1) / SEGMENTS <= gameState.bossHp / gameState.bossHpMax}></span>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      <div class="hud-right panel">
        <div class="counter" role="img" aria-label="Lives {Math.max(0, gameState.lives)}" title="Lives">
          <PixelIcon build={buildHero} scale={3} label="Lives" />
          <PixelText text="X{Math.max(0, gameState.lives)}" color={0xffffff} scale={2} />
        </div>
        <div class="counter" class:empty={shellCount <= 0} role="img" aria-label={grenadeLabel} title={driving ? 'Cannon' : 'Grenades'}>
          <PixelIcon build={buildGrenade} scale={3} label={driving ? 'Cannon' : 'Grenades'} />
          <PixelText text="X{shellCount}" color={shellCount > 0 ? 0xffffff : 0xff5a4a} scale={2} />
        </div>
        <div class="hud-btns">
          <button class="hud-btn" onclick={toggleMute} onmousedown={(e) => e.preventDefault()} aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted} title="Toggle sound">
            <PixelIcon build={muted ? buildSpeakerOff : buildSpeakerOn} scale={3} />
          </button>
          <!-- mousedown does not take focus, so Space (jump) cannot click this button again -->
          <button class="hud-btn" onclick={pauseGame} onpointerup={onTap(pauseGame)} onmousedown={(e) => e.preventDefault()} aria-label="Pause game" title="Pause (P or Esc)">
            <PixelIcon build={buildPause} scale={3} />
          </button>
        </div>
      </div>
    </div>

    <!-- Touch controls: landscape layout. Left thumb: floating stick (its own pointer zone, outside the
         button layer). Right thumb: SHOOT, JUMP, GRENADE. -->
    <FloatingStick bind:this={stick} onchange={onStick} />
    <div
      class="touch-controls"
      inert={gameState.paused}
      role="group"
      aria-label="Touch controls"
      onpointerdown={touchDown}
      onpointermove={touchMove}
      onpointerup={touchUp}
      onpointercancel={touchUp}
      onlostpointercapture={touchUp}
      oncontextmenu={(e) => e.preventDefault()}
    >
      <button type="button" class="act act-shoot" class:pressed={pressed.shoot} data-action="shoot" aria-label={driving ? 'Shoot, MACHINE GUN, unlimited' : ammoLimited ? `Shoot, ${WEAPONS[gameState.weapon].name}, ${gameState.ammo} rounds` : 'Shoot'}>
        <PixelIcon build={buildBullet} scale={iconScale} />
        {#if ammoLimited}
          <span class="badge" class:low={ammoLow} aria-hidden="true">{gameState.ammo}</span>
        {/if}
      </button>
      <button type="button" class="act act-jump" class:pressed={pressed.jump} data-action="jump" aria-label="Jump">
        <PixelIcon build={buildJump} scale={iconScale} />
      </button>
      <button
        type="button"
        class="act act-grenade"
        class:pressed={pressed.grenade}
        class:empty={shellCount <= 0}
        data-action="grenade"
        aria-label={grenadeLabel}
      >
        <PixelIcon build={buildGrenade} scale={iconScale} />
        <span class="badge" aria-hidden="true">{shellCount}</span>
      </button>
    </div>
  {/if}

  <!-- Menu screen: 480x270 baked frame; covers landscape, fills portrait with the art's own colours.
       On touch, a tap anywhere starts the game (the START button bubbles to here; startGame runs once). -->
  {#if gameState.screen === 'menu'}
    <div class="title-screen" role="presentation" inert={panel !== 'none'} style:--sky={skyFill} style:--ground={groundFill} onclick={touchMode ? openSelect : undefined}>
      <div class="fill fill-top" aria-hidden="true"></div>
      <div class="title-stage">
        <canvas class="title-art" bind:this={artCanvas} aria-hidden="true"></canvas>
        <div class="scan" aria-hidden="true"></div>
        <h1 class="sr-only">TembakMan</h1>
      </div>
      <div class="fill fill-bottom"></div>
      {#if gameState.hiScore > 0}
        <p class="hi-score">HI-SCORE {pad7(gameState.hiScore)}</p>
      {/if}
      <button class="start-btn start-btn--alt start-btn--small top-btn" onclick={(e) => { e.stopPropagation(); openScores(); }}>TOP 20</button>
      <button class="start-btn blink" onclick={openSelect}>START GAME</button>
      <ul class="keys" aria-label="Controls">
        <li><kbd>←→</kbd>/<kbd>A D</kbd> move</li>
        <li><kbd>↑</kbd>/<kbd>W</kbd> aim up</li>
        <li><kbd>↓</kbd>/<kbd>S</kbd> crouch</li>
        <li><kbd>SPACE</kbd> jump</li>
        <li><kbd>Z</kbd>/<kbd>X</kbd> shoot</li>
        <li><kbd>C</kbd> grenade</li>
        <li><kbd>↑</kbd> tank in, <kbd>↑</kbd>+<kbd>SPACE</kbd> out</li>
      </ul>
    </div>
  {/if}

  <!-- Hero choice: its own screen, so the title and the run never draw under it -->
  {#if gameState.screen === 'select'}
    <HeroSelect initial={chosenHero} onchoose={startGame} onback={backToTitle} />
  {/if}

  <!-- Stage clear -->
  {#if gameState.screen === 'stage-clear'}
    <div class="overlay overlay--clear overlay--delayed" class:frozen={gameState.paused}>
      <PixelText text="STAGE CLEAR!" color={0xb8ff8a} scale={3} />
      <PixelText text="SCORE {pad7(gameState.score)}" color={0xffffff} scale={2} />
      <PixelText text="PRISONERS {gameState.prisonersFreed}/{gameState.prisonersTotal}" color={0xffffff} scale={2} />
      <p class="lives-line">Lives remaining: {gameState.lives}</p>
    </div>
  {/if}

  <!-- Game over -->
  {#if gameState.screen === 'game-over'}
    <div class="overlay overlay--over" inert={panel !== 'none'}>
      <PixelText text="GAME OVER" color={0xff6a4a} scale={3} />
      <PixelText text="FINAL SCORE {pad7(gameState.score)}" color={0xffffff} scale={2} />
      <div class="overlay-actions">
        <button class="start-btn" onclick={handleRestart}>TRY AGAIN</button>
        <button class="start-btn start-btn--alt" onclick={changeHero}>CHANGE HERO</button>
        {#if gameState.score > 0}
          <button class="start-btn start-btn--alt" disabled={runSent} onclick={openSend}>{runSent ? 'SCORE SENT' : 'SEND SCORE'}</button>
        {/if}
      </div>
    </div>
  {/if}

  <!-- Victory -->
  {#if gameState.screen === 'victory'}
    <div class="overlay overlay--victory overlay--delayed" inert={panel !== 'none'}>
      <PixelText text="MISSION COMPLETE!" color={0xffe060} scale={3} />
      <PixelText text="SCORE {pad7(gameState.score)}" color={0xffffff} scale={2} />
      <PixelText text="PRISONERS {gameState.prisonersFreed}/{gameState.prisonersTotal}" color={0xffffff} scale={2} />
      <PixelText text="HI-SCORE {pad7(gameState.hiScore)}" color={0xffb050} scale={2} />
      <div class="overlay-actions">
        <button class="start-btn" onclick={handleRestart}>PLAY AGAIN</button>
        <button class="start-btn start-btn--alt" onclick={changeHero}>CHANGE HERO</button>
        {#if gameState.score > 0}
          <button class="start-btn start-btn--alt" disabled={runSent} onclick={openSend}>{runSent ? 'SCORE SENT' : 'SEND SCORE'}</button>
        {/if}
      </div>
    </div>
  {/if}

  <!-- Pause: last in the markup, so it sits above the HUD, the touch controls and stage clear -->
  {#if gameState.paused}
    <div class="overlay overlay--pause" role="dialog" aria-modal="true" aria-label="Paused">
      <PixelText text="PAUSED" color={0xffffff} scale={3} />
      <button class="start-btn" onclick={continueGame} onpointerup={onTap(continueGame)} use:focusOnMount>CONTINUE</button>
      <button class="start-btn start-btn--alt" onclick={restartFromPause} onpointerup={onTap(restartFromPause)}>RESTART</button>
      {#if vibrationSupported}
        <button
          type="button"
          class="start-btn start-btn--alt start-btn--small"
          onclick={vibrationClick}
          onpointerup={onTap(vibrationTap)}
        >VIBRATION: {vibrationOn ? 'ON' : 'OFF'}</button>
      {/if}
      <p class="pause-hint">ESC or P to continue</p>
    </div>
  {/if}

  <!-- Online score panels draw above the title and the end overlays -->
  {#if panel === 'send' && sendData}
    <ScoreEntry
      score={sendData.score}
      initialName={sendInitialName}
      send={submitScore}
      onsuccess={onScoreSent}
      onback={closePanel}
    />
  {/if}
  {#if panel === 'scores'}
    <ScoreBoard initial={boardData} onback={closePanel} />
  {/if}
</div>

<style>
  /* The root is a size container: inner CSS uses cqw/cqh and @container, which stay correct
     when the root is rotated (touch portrait), because they follow the root's own layout size. */
  .root {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    container-type: size;
    container-name: game;
    background: #1a0e1c;
    overflow: hidden;
    font-family: 'Courier New', monospace;
    --gold: #ffe060;
    --steel: #b4bccb;
    --ink: #120812;
    /* safe-area insets in content space (landscape: physical sides match) */
    --sa-t: env(safe-area-inset-top);
    --sa-r: env(safe-area-inset-right);
    --sa-b: env(safe-area-inset-bottom);
    --sa-l: env(safe-area-inset-left);
  }

  /* Touch portrait: the root turns 90 degrees clockwise. Content left = physical top, content right =
     physical bottom, content top = physical right, content bottom = physical left. The vw/vh lines are
     fallbacks; each dvw/dvh line after them wins where supported. */
  @media (orientation: portrait) and (pointer: coarse) {
    .root {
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

  :global(body) {
    margin: 0;
    background: #1a0e1c;
  }

  .canvas-container {
    position: absolute;
    inset: 0;
    touch-action: none;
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

  button {
    touch-action: manipulation;
  }

  /* HUD: left panel, boss bar in the middle, right panel. The boss bar shrinks, or takes its own row. */
  .hud {
    position: absolute;
    top: calc(8px + var(--sa-t));
    left: calc(10px + var(--sa-l));
    right: calc(10px + var(--sa-r));
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    column-gap: 8px;
    align-items: start;
    pointer-events: none;
    z-index: 10;
  }

  /* arcade panel behind each HUD group: dark, semi-opaque, thin metal rim */
  .panel {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 8px;
    background: rgba(12, 6, 16, 0.6);
    border: 2px solid var(--ink);
    box-shadow: inset 0 0 0 1px rgba(180, 188, 203, 0.35), 0 2px 0 var(--ink);
  }

  .hud-left { grid-column: 1; min-width: 0; }
  .hud-right { grid-column: 3; align-items: flex-end; }

  .hud-center {
    grid-column: 2;
    min-width: 0;
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }

  .counter {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .counter.empty {
    opacity: 0.85;
  }

  .hud-btns {
    display: flex;
    gap: 6px;
  }

  .hud-btn {
    background: #241a2e;
    border: 2px solid var(--ink);
    box-shadow: inset 0 0 0 1px #7a6a8a, 0 2px 0 var(--ink);
    padding: 4px;
    cursor: pointer;
    pointer-events: all;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
  }

  .pause-hint {
    display: none;
    margin: 0;
    font-size: 0.8rem;
    color: #ffe9c0;
    text-shadow: 1px 1px 0 var(--ink);
  }

  @media (pointer: fine) {
    .pause-hint { display: block; }
  }

  /* a CSS delay is a timer too: it waits during pause */
  .overlay.frozen { animation-play-state: paused; }

  .overlay--pause { background: rgba(12, 6, 16, 0.8); }

  .boss-bar-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
  }

  .boss-label {
    font-size: 12px;
    font-weight: bold;
    color: #fff;
    text-shadow: 1px 1px 0 var(--ink), -1px -1px 0 var(--ink);
  }

  /* segmented boss bar in a riveted metal frame; segments scale with the root width */
  .boss-bar {
    display: flex;
    gap: 1px;
    min-width: 0;
    padding: 3px;
    background: linear-gradient(#e6ecf2, #7c8498 50%, #2a2c44);
    border: 2px solid var(--ink);
    box-shadow: inset 0 -2px 0 #2a2c44;
  }

  .seg {
    width: clamp(3px, 0.9cqw, 8px);
    min-width: 0;
    height: clamp(8px, 2.6cqh, 12px);
    background: #3a1a28;
    border: 1px solid var(--ink);
  }

  .seg.on {
    background: linear-gradient(#ffe060, #ff8a2a 60%, #d8302a);
  }

  /* narrow root: the boss bar gets its own row under the panels */
  @container game (max-width: 480px) {
    .hud { row-gap: 4px; }
    .hud-center { grid-column: 1 / -1; grid-row: 2; }
  }

  /* Touch controls. Sizes follow the root height, so 568x320 through 932x430 never overlap. */
  .touch-controls {
    --b: clamp(52px, 17cqh, 74px);   /* round button */
    --s: calc(var(--b) * 1.6);       /* SHOOT */
    --g: clamp(6px, 2cqh, 10px);     /* gap */
    --mb: calc(clamp(8px, 3cqh, 14px) + var(--sa-b));
    --mr: calc(clamp(8px, 3cqh, 14px) + var(--sa-r));
    --ink: #120812;
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 10;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  @media (pointer: fine) {
    .touch-controls { display: none; }
  }

  .act {
    position: absolute;
    display: grid;
    place-items: center;
    padding: 0;
    width: var(--b);
    height: var(--b);
    border: 0;
    border-radius: 50%;
    background: none;
    --face: radial-gradient(circle at 35% 30%, #fffdf2, #e2d9bd 50%, #8a7c5e 100%);
    pointer-events: auto;
    touch-action: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    isolation: isolate; /* keeps the face (z-index -1) inside the button */
  }

  /* the face is see-through, because enemies arrive behind these buttons; the icon and the badge stay solid */
  .act::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    box-sizing: border-box;
    border: 2px solid rgba(244, 238, 220, 0.9);
    border-radius: 50%;
    background: var(--face);
    box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.22), 0 3px 0 var(--ink);
    opacity: 0.5;
  }

  /* pressed state is a class (set from the pointer tracker), so it stays correct with several fingers */
  .act.pressed {
    transform: translateY(3px);
    filter: brightness(1.2);
  }
  .act.pressed::before {
    opacity: 0.8;
    box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.22), 0 1px 0 var(--ink);
  }

  .act :global(canvas) {
    pointer-events: none;
  }

  /* hub: SHOOT in the corner (largest); JUMP to its left; GRENADE up and left, on a 45-degree arc */
  .act-shoot {
    right: var(--mr);
    bottom: var(--mb);
    width: var(--s);
    height: var(--s);
    --face: radial-gradient(circle at 35% 30%, #ffc0a6, #d8302a 55%, #7a1420);
  }
  .act-jump {
    right: calc(var(--mr) + var(--s) + var(--g));
    bottom: calc(var(--mb) + var(--s) / 2 - var(--b) / 2);
  }
  .act-grenade {
    right: calc(var(--mr) + var(--s) / 2 + (var(--s) / 2 + var(--g) + var(--b) / 2) * 0.7071 - var(--b) / 2);
    bottom: calc(var(--mb) + var(--s) / 2 + (var(--s) / 2 + var(--g) + var(--b) / 2) * 0.7071 - var(--b) / 2);
    --face: radial-gradient(circle at 35% 30%, #d6ecff, #2a6ad8 55%, #1a3a7a);
  }

  .act-grenade.empty {
    filter: grayscale(1) brightness(0.7);
    opacity: 0.4;
  }

  /* ammo count on the grenade button */
  .badge {
    position: absolute;
    top: -12px;
    right: -6px;
    min-width: 26px;
    height: 26px;
    padding: 0 5px;
    box-sizing: border-box;
    display: grid;
    place-items: center;
    border: 2px solid #ffe060;
    border-radius: 13px;
    background: #120812;
    color: #fff0a0;
    font: bold 15px/1 'Courier New', monospace;
    text-shadow: none;
    box-shadow: 0 2px 0 #000;
  }

  .act-grenade.empty .badge,
  .badge.low {
    color: #ff5a4a;
  }

  /* the stage line and the weapon (icon + rounds) share one row in the left panel */
  .stage-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .weapon {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  /* KURA armour row: short label and a small segmented bar in the left panel */
  .vehicle-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .vehicle-name {
    font: bold 0.8rem 'Courier New', monospace;
    letter-spacing: 1px;
    color: #b8ffd8;
    text-shadow: 1px 1px 0 var(--ink);
  }

  .vehicle-bar {
    display: flex;
    gap: 1px;
    padding: 1px;
    background: var(--ink);
    border: 1px solid #b0c8b8;
  }

  .armour-seg {
    width: clamp(3px, 0.7cqw, 6px);
    height: clamp(5px, 1.6cqh, 8px);
    background: #20362e;
  }

  .armour-seg.on {
    background: linear-gradient(#b8ffd8, #2fa884 60%, #1a5a48);
  }

  /* Title screen. Landscape: the 16:9 frame covers the root (no letterbox). Excess width is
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
    --w: max(100cqw, calc(100cqh * 16 / 9));
    position: absolute;
    width: var(--w);
    height: calc(var(--w) * 9 / 16);
    left: calc((100cqw - var(--w)) * 0.25);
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

  /* Portrait root (desktop window only; touch portrait is rotated to landscape):
     art at full width (contain); sky colour above it, ground colour below it */
  @container game (orientation: portrait) {
    .title-stage {
      position: relative;
      left: 0;
      top: 0;
      --w: 100cqw;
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
    top: calc(8px + var(--sa-t));
    right: calc(12px + var(--sa-r));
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
    bottom: calc(44px + var(--sa-b));
    transform: translateX(-50%);
    font-size: clamp(1rem, 2.6cqh, 1.4rem);
    padding: 10px 28px;
    white-space: nowrap;
    z-index: 2;
  }

  .title-screen > .start-btn:hover { transform: translateX(-50%) translateY(-2px); }
  .title-screen > .start-btn:active { transform: translateX(-50%) translateY(3px); }

  /* TOP 20 sits top-right under HI-SCORE, clear of the update banner (top-left) and START */
  .title-screen > .top-btn {
    left: auto;
    bottom: auto;
    top: calc(42px + var(--sa-t));
    right: calc(12px + var(--sa-r));
    min-height: 44px;
    padding: 4px 14px;
    font-size: 0.9rem;
    transform: none;
  }
  .title-screen > .top-btn:hover { transform: translateY(-2px); }
  .title-screen > .top-btn:active { transform: translateY(3px); }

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
    font: bold clamp(1rem, 3cqh, 1.25rem) 'Courier New', monospace;
    letter-spacing: 0.12em;
    background: linear-gradient(#fff3a0, var(--gold) 55%, #c8801a);
    color: var(--ink);
    border: 3px solid var(--ink);
    border-radius: 4px;
    box-shadow: inset 0 -4px 0 rgba(0,0,0,0.25), 0 5px 0 var(--ink);
    cursor: pointer;
    transition: transform 0.08s;
  }

  .start-btn--alt { background: linear-gradient(#5a4488, #3a2a60 55%, #241640); color: #ffe9c0; }
  .start-btn--small {
    min-height: 44px;
    padding: 8px 24px;
    font-size: clamp(0.8rem, 2.3cqh, 1rem);
  }
  .start-btn:hover { transform: translateY(-2px); }
  .start-btn:active { transform: translateY(3px); box-shadow: 0 2px 0 var(--ink); }
  .start-btn:disabled { opacity: 0.5; cursor: default; transform: none; }

  /* PRESS START style pulse: brightness and glow only. The button never hides, so it always takes taps. */
  .blink {
    animation: pulse 1s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% {
      filter: brightness(1);
      box-shadow: inset 0 -4px 0 rgba(0,0,0,0.25), 0 5px 0 var(--ink), 0 0 0 0 rgba(255, 224, 96, 0);
    }
    50% {
      filter: brightness(1.15);
      box-shadow: inset 0 -4px 0 rgba(0,0,0,0.25), 0 5px 0 var(--ink), 0 0 16px 4px rgba(255, 224, 96, 0.55);
    }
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
    gap: clamp(8px, 2cqh, 16px);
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

  .overlay-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: clamp(6px, 2cqh, 12px);
    max-width: 100%;
  }

  /* Stage clear and victory wait 1.3 s so the boss death animation plays first.
     Reduced motion: no fade, the overlay still appears at the same delay. */
  .overlay--delayed { animation: overlay-in 0.35s ease-out 1.3s both; }
  /* the flying boss falls for about 2.2 s before the victory screen appears */
  .overlay--victory.overlay--delayed { animation-delay: 2.4s; }
  @keyframes overlay-in {
    /* hidden, not only transparent: the buttons must not take a tap before they show */
    from { opacity: 0; visibility: hidden; }
    to { opacity: 1; visibility: visible; }
  }
  @media (prefers-reduced-motion: reduce) {
    .overlay--delayed { animation: overlay-in 0.001s linear 1.3s both; }
    .overlay--victory.overlay--delayed { animation-delay: 2.4s; }
  }

  /* touch devices have no keyboard: the key hints would only sit on top of the art */
  @media (pointer: coarse) {
    .keys { display: none; }
  }

  /* short roots (landscape phones): compact spacing so the text and buttons fit */
  @container game (max-height: 500px) {
    .overlay { gap: 6px; }
    .title-screen > .start-btn:not(.top-btn) { font-size: 0.95rem; padding: 6px 18px; bottom: calc(40px + var(--sa-b)); }
    .keys { font-size: 0.7rem; }
  }

  @container game (max-height: 400px) {
    .overlay .start-btn { font-size: 0.85rem; padding: 4px 14px; min-height: 44px; }
    .overlay-actions { gap: 6px; }
  }

  @container game (max-width: 720px) {
    .keys { gap: 5px; font-size: 0.63rem; }
    .keys kbd { min-width: 16px; padding: 2px 3px; }
  }

  /* touch landscape: no key bar, so START drops onto the ground strip and stays off the hero's face and gun */
  @media (pointer: coarse) {
    .title-screen > .start-btn:not(.top-btn) { bottom: calc(10px + var(--sa-b)); }
  }
</style>
