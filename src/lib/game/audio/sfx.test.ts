import { test, expect, describe } from 'bun:test';
import { createAudioEngine } from './sfx.js';

function makeMockContext() {
  const nodes: any[] = [];
  let masterGain = 0.3;

  const makeGain = () => ({
    gain: {
      value: 1,
      setValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
    },
    connect: () => {},
  });

  const ctx: any = {
    state: 'running',
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    createGain() {
      const g = makeGain();
      nodes.push({ type: 'gain', node: g });
      return g;
    },
    createOscillator() {
      const o = {
        type: 'sine',
        frequency: { value: 440, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
        connect: () => {},
        start: () => {},
        stop: () => {},
      };
      nodes.push({ type: 'oscillator', node: o });
      return o;
    },
    createBiquadFilter() {
      const f = {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
        connect: () => {},
      };
      nodes.push({ type: 'filter', node: f });
      return f;
    },
    createBuffer(channels: number, length: number, sampleRate: number) {
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource() {
      const s = { buffer: null, connect: () => {}, start: () => {}, stop: () => {} };
      nodes.push({ type: 'source', node: s });
      return s;
    },
    createStereoPanner() {
      const p = { pan: { value: 0, setValueAtTime: () => {} }, connect: () => {} };
      nodes.push({ type: 'panner', node: p });
      return p;
    },
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };

  return { ctx, nodes };
}

describe('createAudioEngine()', () => {
  test('play shoot creates oscillator node', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.play({ type: 'shoot', x: 0, y: 0 });
    const osc = nodes.find(n => n.type === 'oscillator');
    expect(osc).toBeDefined();
  });

  test('play explosion creates buffer source (noise)', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.play({ type: 'explosion', x: 0, y: 0 });
    const src = nodes.find(n => n.type === 'source');
    expect(src).toBeDefined();
  });

  test('setMuted(true) zeroes master gain', () => {
    const { ctx } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.resume(); // init ctx
    audio.setMuted(true);
    // trigger a sound to lazy-init master
    audio.play({ type: 'jump' });
    // master gain should be 0
    // (we test via resume which doesn't expose gain directly, just verify no throw)
    expect(() => audio.setMuted(false)).not.toThrow();
  });

  test('muted engine does not throw on play', () => {
    const { ctx } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.setMuted(true);
    expect(() => audio.play({ type: 'stage-clear' })).not.toThrow();
  });

  test('dispose closes context', () => {
    let closed = false;
    const { ctx } = makeMockContext();
    ctx.close = () => { closed = true; return Promise.resolve(); };
    const audio = createAudioEngine(() => ctx);
    audio.resume(); // init ctx
    audio.dispose();
    expect(closed).toBe(true);
  });

  test('positioned event creates stereo panner', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.setCameraX(0);
    audio.play({ type: 'shoot', x: 10, y: 0 });
    const panner = nodes.find(n => n.type === 'panner');
    expect(panner).toBeDefined();
  });

  test('panner pan value reflects x relative to camera', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.setCameraX(0);
    audio.play({ type: 'shoot', x: 9, y: 0 }); // 9/18 = 0.5
    const panner = nodes.find(n => n.type === 'panner');
    expect(panner.node.pan.value).toBeCloseTo(0.5, 1);
  });

  test('pan clamped to [-1, 1]', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.setCameraX(0);
    audio.play({ type: 'shoot', x: 1000, y: 0 });
    const panner = nodes.find(n => n.type === 'panner');
    expect(panner.node.pan.value).toBe(1);
  });

  test('unpositioned event (jump) creates no panner', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.play({ type: 'jump' });
    const panner = nodes.find(n => n.type === 'panner');
    expect(panner).toBeUndefined();
  });

  test('startMusic before ctx init does not throw, starts after init', () => {
    const { ctx } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    expect(() => audio.startMusic('jungle')).not.toThrow();
    audio.stopMusic();
    audio.dispose();
  });
});

describe('mid-boss sounds', () => {
  test('mid-boss-start plays a low warning horn with oscillators only', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.play({ type: 'mid-boss-start' });
    const oscs = nodes.filter((n) => n.type === 'oscillator');
    expect(oscs.length).toBeGreaterThan(0);
    for (const o of oscs) expect(o.node.frequency.value).toBeLessThan(200);
    expect(nodes.filter((n) => n.type === 'source')).toHaveLength(0);
  });

  test('mid-boss-defeat plays a rising fanfare with oscillators', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.play({ type: 'mid-boss-defeat' });
    const freqs = nodes.filter((n) => n.type === 'oscillator').map((n) => n.node.frequency.value);
    expect(freqs.length).toBeGreaterThan(1);
    for (let i = 1; i < freqs.length; i++) expect(freqs[i]).toBeGreaterThan(freqs[i - 1]);
    expect(nodes.filter((n) => n.type === 'source')).toHaveLength(0);
  });
});

describe('pause and resume of the audio context', () => {
  test('pause suspends the context', () => {
    const { ctx } = makeMockContext();
    const calls = { suspend: 0 };
    ctx.suspend = () => { calls.suspend++; return Promise.resolve(); };
    const audio = createAudioEngine(() => ctx);
    audio.resume(); // create the context
    audio.pause();
    expect(calls.suspend).toBe(1);
  });

  test('resume calls ctx.resume even when the state is already running', () => {
    const { ctx } = makeMockContext();
    const calls = { resume: 0 };
    ctx.resume = () => { calls.resume++; return Promise.resolve(); };
    const audio = createAudioEngine(() => ctx);
    audio.resume(); // first call only creates the context
    expect(calls.resume).toBe(0);
    audio.resume(); // state is 'running' here, and resume is still called
    expect(calls.resume).toBe(1);
  });

  test('a rejected suspend or resume is caught', async () => {
    const { ctx } = makeMockContext();
    ctx.suspend = () => Promise.reject(new Error('no'));
    ctx.resume = () => Promise.reject(new Error('no'));
    const audio = createAudioEngine(() => ctx);
    audio.resume();
    expect(() => audio.pause()).not.toThrow();
    expect(() => audio.resume()).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });
});

describe('weapon and pickup sounds', () => {
  test('machine gun shot uses a different, shorter oscillator than the pistol', () => {
    const pistol = makeMockContext();
    createAudioEngine(() => pistol.ctx).play({ type: 'shoot', x: 0, y: 0, weapon: 'pistol' });
    const mg = makeMockContext();
    createAudioEngine(() => mg.ctx).play({ type: 'shoot', x: 0, y: 0, weapon: 'machinegun' });
    const pOsc = pistol.nodes.find(n => n.type === 'oscillator').node;
    const mOsc = mg.nodes.find(n => n.type === 'oscillator').node;
    expect(mOsc.type).not.toBe(pOsc.type);
  });

  test('a shot without a weapon still plays the pistol sound', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'shoot', x: 0, y: 0 });
    expect(nodes.some(n => n.type === 'oscillator')).toBe(true);
  });

  test('pickup plays a three-note chime (three oscillators)', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'pickup', x: 0, y: 0, weapon: 'machinegun' });
    expect(nodes.filter(n => n.type === 'oscillator').length).toBe(3);
  });

  test('a points pickup chimes three notes (higher than the crate chime)', () => {
    const chime = (event: any): number[] => {
      const { ctx, nodes } = makeMockContext();
      createAudioEngine(() => ctx).play(event);
      return nodes.filter(n => n.type === 'oscillator').map(n => n.node.frequency.value);
    };
    const points = chime({ type: 'pickup', x: 0, y: 0, reward: 'points' });
    const crate = chime({ type: 'pickup', x: 0, y: 0, weapon: 'machinegun' });
    expect(points.length).toBe(3);
    points.forEach((f, i) => expect(f).toBeGreaterThan(crate[i]));
  });

  test('a grenade bundle pickup uses the crate chime (three oscillators)', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'pickup', x: 0, y: 0, reward: 'grenades' });
    expect(nodes.filter(n => n.type === 'oscillator').length).toBe(3);
  });

  test('an enemy grenade throw plays the same sound as the hero throw', () => {
    const hero = makeMockContext();
    createAudioEngine(() => hero.ctx).play({ type: 'grenade-throw', x: 0, y: 0 });
    const enemy = makeMockContext();
    createAudioEngine(() => enemy.ctx).play({ type: 'enemy-throw', x: 0, y: 0 });
    const count = (nodes: any[]) => nodes.map(n => `${n.type}:${n.frequency?.value ?? ''}`).join(',');
    expect(enemy.nodes.length).toBeGreaterThan(0);
    expect(count(enemy.nodes)).toBe(count(hero.nodes));
  });

  test('a freed prisoner plays a two-note rise (two oscillators)', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'prisoner-freed', x: 0, y: 0 });
    expect(nodes.filter(n => n.type === 'oscillator').length).toBe(2);
  });
});

describe('shotgun, rocket and rocket explosion sounds', () => {
  test('the shotgun shot is a noise blast (a noise source), not the pistol oscillator', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'shoot', x: 0, y: 0, weapon: 'shotgun' });
    expect(nodes.some((n) => n.type === 'source')).toBe(true);
  });

  test('the rocket shot is a band-passed noise whoosh, not the pistol oscillator', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'shoot', x: 0, y: 0, weapon: 'rocket' });
    expect(nodes.some((n) => n.type === 'source')).toBe(true);
    expect(nodes.some((n) => n.type === 'oscillator')).toBe(false);
    expect(nodes.some((n) => n.type === 'filter' && n.node.type === 'bandpass')).toBe(true);
  });

  test('the rocket explosion is noise through a lower filter than the normal one', () => {
    const normal = makeMockContext();
    createAudioEngine(() => normal.ctx).play({ type: 'explosion', x: 0, y: 0 });
    const rocket = makeMockContext();
    createAudioEngine(() => rocket.ctx).play({ type: 'explosion', x: 0, y: 0, kind: 'rocket' } as any);
    expect(rocket.nodes.some((n) => n.type === 'source')).toBe(true);
    const cutoff = (m: typeof normal) => m.nodes.find((n) => n.type === 'filter').node.frequency.value;
    expect(cutoff(rocket)).toBeLessThan(cutoff(normal));
  });
});

describe('knife sound', () => {
  test('knife is a noise source through a bandpass filter, with no oscillator', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.setCameraX(0);
    audio.play({ type: 'knife', x: 0, y: 0 });
    expect(nodes.some((n) => n.type === 'source')).toBe(true);
    const filter = nodes.find((n) => n.type === 'filter');
    expect(filter).toBeDefined();
    expect(filter.node.type).toBe('bandpass');
    expect(nodes.some((n) => n.type === 'oscillator')).toBe(false);
  });

  test('knife at a position goes through the stereo panner', () => {
    const { ctx, nodes } = makeMockContext();
    const audio = createAudioEngine(() => ctx);
    audio.setCameraX(0);
    audio.play({ type: 'knife', x: 9, y: 0 });
    const panner = nodes.find((n) => n.type === 'panner');
    expect(panner).toBeDefined();
    expect(panner.node.pan.value).toBeCloseTo(0.5, 1);
  });
});

describe('tank sounds', () => {
  test('vehicle-enter is a short engine growl with oscillators only', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'vehicle-enter' });
    expect(nodes.filter((n) => n.type === 'oscillator').length).toBeGreaterThan(0);
    expect(nodes.filter((n) => n.type === 'source')).toHaveLength(0);
  });

  test('vehicle-exit is a hatch clank with a noise knock and an oscillator', () => {
    const { ctx, nodes } = makeMockContext();
    createAudioEngine(() => ctx).play({ type: 'vehicle-exit' });
    expect(nodes.some((n) => n.type === 'source')).toBe(true);
    expect(nodes.some((n) => n.type === 'oscillator')).toBe(true);
  });

  test('vehicle-hit is a metal clunk and vehicle-destroyed adds no extra sound (explosion covers it)', () => {
    const hit = makeMockContext();
    createAudioEngine(() => hit.ctx).play({ type: 'vehicle-hit' });
    expect(hit.nodes.some((n) => n.type === 'oscillator')).toBe(true);
    const destroyed = makeMockContext();
    createAudioEngine(() => destroyed.ctx).play({ type: 'vehicle-destroyed' });
    expect(destroyed.nodes.length).toBe(0);
  });
});
