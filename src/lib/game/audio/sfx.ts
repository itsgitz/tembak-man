import type { ExplosionKind, GameEvent } from '../events.js';
import type { WeaponId } from '../weapons.js';
import { createMusicPlayer } from './music.js';
import type { MusicPlayer, MusicTheme, MusicIntensity } from './music.js';

export interface AudioEngine {
  play(event: GameEvent): void;
  /** Suspend the audio clock: music and sound tails stop, and continue from the same place on resume(). */
  pause(): void;
  resume(): void;
  setMuted(muted: boolean): void;
  setCameraX(x: number): void;
  startMusic(theme: MusicTheme): void;
  setMusicIntensity(level: MusicIntensity): void;
  stopMusic(): void;
  dispose(): void;
}

type AudioContextFactory = () => AudioContext;

function defaultContextFactory(): AudioContext {
  return new AudioContext();
}

function noise(ctx: AudioContext, duration: number, freq: number): AudioBufferSourceNode {
  const len = Math.ceil(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

function osc(ctx: AudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}

/** One weapon's shot sound: plays into the destination node. */
type ShotVoice = (c: AudioContext, dest: AudioNode) => void;

/** Shotgun: a low noise blast with a short body thump, about 0.22 s. */
function shotgunShot(c: AudioContext, dest: AudioNode): void {
  const src = noise(c, 0.22, 0);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  lp.frequency.exponentialRampToValueAtTime(200, c.currentTime + 0.22);
  const g = c.createGain();
  g.gain.setValueAtTime(0.5, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.22);
  src.connect(lp);
  lp.connect(g);
  g.connect(dest);
  src.start(c.currentTime);
  src.stop(c.currentTime + 0.22);
  // body thump: a sine that drops fast
  const thump = osc(c, 'sine', detune(110));
  const tg = c.createGain();
  tg.gain.setValueAtTime(0.45, c.currentTime);
  tg.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15);
  thump.frequency.exponentialRampToValueAtTime(45, c.currentTime + 0.15);
  thump.connect(tg);
  tg.connect(dest);
  thump.start(c.currentTime);
  thump.stop(c.currentTime + 0.15);
}

/** Rocket launch: a noise whoosh whose band sweeps up, about 0.3 s. */
function rocketShot(c: AudioContext, dest: AudioNode): void {
  const src = noise(c, 0.3, 0);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(300, c.currentTime);
  bp.frequency.exponentialRampToValueAtTime(1800, c.currentTime + 0.3);
  const g = c.createGain();
  g.gain.setValueAtTime(0.3, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.3);
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(c.currentTime);
  src.stop(c.currentTime + 0.3);
}

/** Shot voice per weapon. Pistol and machine gun are handled in playShoot. */
const SHOT_VOICE: Partial<Record<WeaponId, ShotVoice>> = {
  shotgun: shotgunShot,
  rocket: rocketShot,
};

// ±3% random pitch spread — avoids machine-gun same-sample fatigue
const DETUNE_SPREAD = 0.06;
function detune(base: number): number {
  return base * (1 + (Math.random() - 0.5) * DETUNE_SPREAD);
}

// pan range in world units — matches camera half-view at ~16:9
const PAN_RANGE = 18;

export function createAudioEngine(contextFactory: AudioContextFactory = defaultContextFactory): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let music: MusicPlayer | null = null;
  let muted = false;
  let cameraX = 0;
  let pendingTheme: MusicTheme | null = null;

  function getCtx(): { ctx: AudioContext; sfx: GainNode } {
    if (!ctx) {
      ctx = contextFactory();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.3;
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 1;
      sfxGain.connect(master);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.55;
      musicGain.connect(master);
      music = createMusicPlayer(ctx, musicGain);
      if (pendingTheme) { music.start(pendingTheme); pendingTheme = null; }
    }
    return { ctx, sfx: sfxGain! };
  }

  // route a per-SFX gain through a stereo panner when the event carries x
  function out(c: AudioContext, sfx: GainNode, x?: number): AudioNode {
    if (x === undefined || typeof c.createStereoPanner !== 'function') return sfx;
    const panner = c.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, (x - cameraX) / PAN_RANGE));
    panner.connect(sfx);
    return panner;
  }

  function playShoot(x?: number, weapon?: WeaponId): void {
    const { ctx: c, sfx } = getCtx();
    const dest = out(c, sfx, x);
    const voice = weapon ? SHOT_VOICE[weapon] : undefined;
    if (voice) { voice(c, dest); return; }
    if (weapon === 'machinegun') {
      // short, sharp burst: a sawtooth that drops fast, a little quieter so 12 a second is not tiring
      const m = osc(c, 'sawtooth', detune(520));
      const mg = c.createGain();
      mg.gain.setValueAtTime(0.22, c.currentTime);
      mg.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.05);
      m.frequency.exponentialRampToValueAtTime(260, c.currentTime + 0.05);
      m.connect(mg);
      mg.connect(dest);
      m.start(c.currentTime);
      m.stop(c.currentTime + 0.05);
      return;
    }
    const o = osc(c, 'square', detune(280));
    const g = c.createGain();
    g.gain.setValueAtTime(0.4, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.08);
    o.connect(g);
    g.connect(dest);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.08);
  }

  /** Knife swish: a quiet band of noise that sweeps up in pitch, about 0.12 s. No oscillator. */
  function playKnife(x?: number): void {
    const { ctx: c, sfx } = getCtx();
    const dest = out(c, sfx, x);
    const src = noise(c, 0.12, 0);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1500, c.currentTime);
    bp.frequency.exponentialRampToValueAtTime(5000, c.currentTime + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.25, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.12);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(c.currentTime);
    src.stop(c.currentTime + 0.12);
  }

  /** Crate pickup: a short rising three-note chime. Points items chime a little higher. */
  function playPickup(higher = false): void {
    const { ctx: c, sfx } = getCtx();
    const notes = higher ? [784, 988, 1318] : [523, 659, 784];
    notes.forEach((freq, i) => {
      const o = osc(c, 'triangle', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.07;
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.12);
    });
  }

  /** A prisoner is freed: a short, happy two-note rise. */
  function playPrisonerFreed(): void {
    const { ctx: c, sfx } = getCtx();
    [392, 587].forEach((freq, i) => {
      const o = osc(c, 'triangle', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.16);
    });
  }

  function playGrenadeThrow(x?: number): void {
    const { ctx: c, sfx } = getCtx();
    const dest = out(c, sfx, x);
    const o = osc(c, 'sine', detune(400));
    const g = c.createGain();
    g.gain.setValueAtTime(0.25, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.18);
    o.frequency.linearRampToValueAtTime(180, c.currentTime + 0.18);
    o.connect(g);
    g.connect(dest);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.18);
  }

  function playExplosion(x?: number, kind?: ExplosionKind): void {
    const { ctx: c, sfx } = getCtx();
    const dest = out(c, sfx, x);
    // a rocket blast is a little lower and longer than the others
    const rocket = kind === 'rocket';
    const len = rocket ? 0.8 : 0.5;
    const src = noise(c, len, 0);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = rocket ? 450 : 600;
    filter.frequency.exponentialRampToValueAtTime(rocket ? 60 : 80, c.currentTime + len * 0.8);
    const g = c.createGain();
    g.gain.setValueAtTime(rocket ? 0.7 : 0.8, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + len);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(c.currentTime);
    src.stop(c.currentTime + len);
  }

  function playJump(): void {
    const { ctx: c, sfx } = getCtx();
    const o = osc(c, 'triangle', 180);
    const g = c.createGain();
    g.gain.setValueAtTime(0.3, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15);
    o.frequency.linearRampToValueAtTime(350, c.currentTime + 0.15);
    o.connect(g);
    g.connect(sfx);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.15);
  }

  function playPlayerHit(): void {
    const { ctx: c, sfx } = getCtx();
    const o = osc(c, 'square', 90);
    const g = c.createGain();
    g.gain.setValueAtTime(0.5, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.2);
    const distFreq = c.createBiquadFilter();
    distFreq.type = 'highpass';
    distFreq.frequency.value = 200;
    o.connect(distFreq);
    distFreq.connect(g);
    g.connect(sfx);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.2);
  }

  /** Shield clang: two detuned oscillators at about 1900 and 2650 Hz, 0.09 s. Quiet, no noise source. */
  function playShieldHit(x?: number): void {
    const { ctx: c, sfx } = getCtx();
    const dest = out(c, sfx, x);
    const g = c.createGain();
    g.gain.setValueAtTime(0.16, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.09);
    g.connect(dest);
    const hi = osc(c, 'triangle', 1900);
    const lo = osc(c, 'square', 2650);
    lo.detune.value = -12;
    hi.connect(g);
    lo.connect(g);
    hi.start(c.currentTime);
    lo.start(c.currentTime);
    hi.stop(c.currentTime + 0.09);
    lo.stop(c.currentTime + 0.09);
  }

  function playEnemyDeath(x?: number): void {
    const { ctx: c, sfx } = getCtx();
    const dest = out(c, sfx, x);
    const src = noise(c, 0.2, 0);
    const o = osc(c, 'square', detune(200));
    const g = c.createGain();
    g.gain.setValueAtTime(0.35, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.2);
    o.frequency.linearRampToValueAtTime(80, c.currentTime + 0.2);
    o.connect(g);
    src.connect(g);
    g.connect(dest);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.2);
    src.start(c.currentTime);
    src.stop(c.currentTime + 0.2);
  }

  function playBossPhase(): void {
    const { ctx: c, sfx } = getCtx();
    const notes = [300, 250];
    notes.forEach((freq, i) => {
      const o = osc(c, 'sawtooth', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.16);
    });
  }

  /** Mid-boss appears: a short low warning horn. */
  function playMidBossStart(): void {
    const { ctx: c, sfx } = getCtx();
    const notes = [130, 98];
    notes.forEach((freq, i) => {
      const o = osc(c, 'sawtooth', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.22;
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.24);
    });
  }

  /** Mid-boss defeated: a short rising fanfare. */
  function playMidBossDefeat(): void {
    const { ctx: c, sfx } = getCtx();
    const notes = [262, 330, 392, 523, 659];
    notes.forEach((freq, i) => {
      const o = osc(c, 'square', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.1;
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.14);
    });
  }


  /** Tank engine start: a short low growl that ramps up. */
  function playVehicleEnter(): void {
    const { ctx: c, sfx } = getCtx();
    const o = osc(c, 'sawtooth', 55);
    const o2 = osc(c, 'triangle', 110);
    const g = c.createGain();
    g.gain.setValueAtTime(0.32, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.24);
    o.frequency.exponentialRampToValueAtTime(130, c.currentTime + 0.22);
    o2.frequency.exponentialRampToValueAtTime(240, c.currentTime + 0.22);
    o.connect(g);
    o2.connect(g);
    g.connect(sfx);
    o.start(c.currentTime);
    o2.start(c.currentTime);
    o.stop(c.currentTime + 0.24);
    o2.stop(c.currentTime + 0.24);
  }

  /** Hatch clank on exit: a short metallic knock. */
  function playVehicleExit(): void {
    const { ctx: c, sfx } = getCtx();
    const src = noise(c, 0.07, 0);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700;
    const g = c.createGain();
    g.gain.setValueAtTime(0.28, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.09);
    const o = osc(c, 'triangle', detune(760));
    const og = c.createGain();
    og.gain.setValueAtTime(0.18, c.currentTime);
    og.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.09);
    o.frequency.exponentialRampToValueAtTime(360, c.currentTime + 0.09);
    src.connect(bp);
    bp.connect(g);
    g.connect(sfx);
    o.connect(og);
    og.connect(sfx);
    src.start(c.currentTime);
    src.stop(c.currentTime + 0.09);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.09);
  }

  /** A dull metal clunk when the tank takes a hit. */
  function playVehicleHit(): void {
    const { ctx: c, sfx } = getCtx();
    const o = osc(c, 'square', detune(180));
    const g = c.createGain();
    g.gain.setValueAtTime(0.42, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.11);
    o.frequency.exponentialRampToValueAtTime(62, c.currentTime + 0.11);
    const src = noise(c, 0.05, 0);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.22, c.currentTime);
    ng.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.05);
    o.connect(g);
    g.connect(sfx);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(sfx);
    o.start(c.currentTime);
    o.stop(c.currentTime + 0.11);
    src.start(c.currentTime);
    src.stop(c.currentTime + 0.05);
  }

  function playStageClear(): void {
    const { ctx: c, sfx } = getCtx();
    const notes = [262, 330, 392, 523];
    notes.forEach((freq, i) => {
      const o = osc(c, 'square', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.13;
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.12);
    });
  }

  function playGameOver(): void {
    const { ctx: c, sfx } = getCtx();
    const notes = [392, 330, 262, 196];
    notes.forEach((freq, i) => {
      const o = osc(c, 'triangle', freq);
      const g = c.createGain();
      const t = c.currentTime + i * 0.2;
      g.gain.setValueAtTime(0.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + 0.18);
    });
  }

  return {
    play(event: GameEvent): void {
      if (muted) return;
      try {
        switch (event.type) {
          case 'shoot': playShoot(event.x, event.weapon); break;
          case 'pickup': playPickup(event.reward === 'points'); break;
          case 'prisoner-freed': playPrisonerFreed(); break;
          case 'grenade-throw': playGrenadeThrow(event.x); break;
          case 'enemy-throw': playGrenadeThrow(event.x); break;
          case 'explosion': playExplosion(event.x, event.kind); break;
          case 'jump': playJump(); break;
          case 'knife': playKnife(event.x); break;
          case 'shield-hit': playShieldHit(event.x); break;
          case 'player-hit': playPlayerHit(); break;
          case 'vehicle-enter': playVehicleEnter(); break;
          case 'vehicle-exit': playVehicleExit(); break;
          case 'vehicle-hit': playVehicleHit(); break;
          case 'vehicle-destroyed': /* the explosion event covers the sound */ break;
          case 'enemy-death': playEnemyDeath(event.x); break;
          case 'boss-phase': playBossPhase(); break;
          case 'mid-boss-start': playMidBossStart(); break;
          case 'mid-boss-defeat': playMidBossDefeat(); break;
          case 'stage-clear': playStageClear(); break;
          case 'game-over': playGameOver(); break;
        }
      } catch {
        // silently ignore audio errors (context not ready etc.)
      }
    },

    pause(): void {
      if (!ctx) return;
      try { ctx.suspend().catch(() => {}); } catch { /* ignore */ }
    },

    resume(): void {
      // always ask: a suspend may still be pending, and iOS reports 'interrupted' instead of 'suspended'
      if (ctx) {
        try { ctx.resume().catch(() => {}); } catch { /* ignore */ }
      } else {
        getCtx(); // lazy init on first gesture
      }
    },

    setMuted(m: boolean): void {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.3;
    },

    setCameraX(x: number): void {
      cameraX = x;
    },

    startMusic(theme: MusicTheme): void {
      try {
        if (!ctx) { pendingTheme = theme; getCtx(); return; }
        music?.start(theme);
      } catch { /* ignore */ }
    },

    setMusicIntensity(level: MusicIntensity): void {
      music?.setIntensity(level);
    },

    stopMusic(): void {
      music?.stop();
    },

    dispose(): void {
      music?.dispose();
      music = null;
      ctx?.close();
      ctx = null;
      master = null;
      sfxGain = null;
      musicGain = null;
    },
  };
}
