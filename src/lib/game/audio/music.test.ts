import { test, expect, describe } from 'bun:test';
import { createMusicPlayer } from './music.js';

function makeMockContext() {
  const nodes: any[] = [];

  const ctx: any = {
    currentTime: 0,
    sampleRate: 44100,
    createGain() {
      const g = {
        gain: { value: 1, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
        connect: () => {},
      };
      nodes.push({ type: 'gain', node: g });
      return g;
    },
    createOscillator() {
      const o = {
        type: 'sine',
        frequency: { value: 440 },
        connect: () => {},
        start: () => {},
        stop: () => {},
      };
      nodes.push({ type: 'oscillator', node: o });
      return o;
    },
    createBiquadFilter() {
      const f = { type: 'lowpass', frequency: { value: 0 }, connect: () => {} };
      nodes.push({ type: 'filter', node: f });
      return f;
    },
    createBuffer(_ch: number, length: number) {
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource() {
      const s = { buffer: null, connect: () => {}, start: () => {}, stop: () => {} };
      nodes.push({ type: 'source', node: s });
      return s;
    },
  };

  const musicGain: any = { connect: () => {}, gain: { value: 1 } };

  return { ctx, musicGain, nodes };
}

describe('createMusicPlayer', () => {
  test('tick before start schedules nothing', () => {
    const { ctx, musicGain, nodes } = makeMockContext();
    const m = createMusicPlayer(ctx, musicGain);
    m.tick();
    expect(nodes.length).toBe(0);
    m.dispose();
  });

  test('start + tick schedules oscillator notes', () => {
    const { ctx, musicGain, nodes } = makeMockContext();
    const m = createMusicPlayer(ctx, musicGain);
    m.start('jungle');
    m.tick();
    // jungle normal step 0 has lead + bass + hat
    const oscs = nodes.filter(n => n.type === 'oscillator');
    expect(oscs.length).toBeGreaterThan(0);
    m.dispose();
  });

  test('stop halts scheduling', () => {
    const { ctx, musicGain, nodes } = makeMockContext();
    const m = createMusicPlayer(ctx, musicGain);
    m.start('jungle');
    m.tick();
    m.stop();
    const count = nodes.length;
    ctx.currentTime += 1;
    m.tick();
    expect(nodes.length).toBe(count);
    m.dispose();
  });

  test('catch-up clamp prevents backlog after long gap', () => {
    const { ctx, musicGain, nodes } = makeMockContext();
    const m = createMusicPlayer(ctx, musicGain);
    m.start('industrial');
    m.tick();
    const before = nodes.length;
    // simulate tab backgrounded 30s — without clamp this would schedule ~960 steps
    ctx.currentTime += 30;
    m.tick();
    const scheduled = nodes.length - before;
    // only the ~0.1s lookahead window should be scheduled (few steps, each ≤3 nodes + gains)
    expect(scheduled).toBeLessThan(30);
    m.dispose();
  });


  test('every theme has a normal and a boss pattern, and snow is its own tune', () => {
    function collect(theme: 'jungle' | 'industrial' | 'snow', intensity: 'normal' | 'boss'): number[] {
      const { ctx, musicGain, nodes } = makeMockContext();
      const m = createMusicPlayer(ctx, musicGain);
      m.start(theme);
      m.setIntensity(intensity);
      for (let i = 0; i < 60; i++) {
        m.tick();
        ctx.currentTime += 0.025;
      }
      m.dispose();
      return nodes.filter((n) => n.type === 'oscillator').map((n) => n.node.frequency.value);
    }
    const themes = ['jungle', 'industrial', 'snow'] as const;
    const normal: Record<string, number[]> = {};
    const boss: Record<string, number[]> = {};
    for (const theme of themes) {
      normal[theme] = collect(theme, 'normal');
      boss[theme] = collect(theme, 'boss');
      expect(normal[theme].length, `${theme} normal`).toBeGreaterThan(0);
      expect(boss[theme].length, `${theme} boss`).toBeGreaterThan(0);
      expect(normal[theme], `${theme} normal differs from boss`).not.toEqual(boss[theme]);
    }
    // snow is distinct from both earlier themes in normal and boss mode
    for (const other of ['jungle', 'industrial'] as const) {
      expect(normal.snow).not.toEqual(normal[other]);
      expect(boss.snow).not.toEqual(boss[other]);
    }
    // snow normal uses D minor bell tones and a steady D bass
    expect(normal.snow).toContain(587);
    expect(normal.snow).toContain(147);
  });

  test('setIntensity does not throw and scheduling continues', () => {
    const { ctx, musicGain, nodes } = makeMockContext();
    const m = createMusicPlayer(ctx, musicGain);
    m.start('jungle');
    m.tick();
    m.setIntensity('boss');
    ctx.currentTime += 0.2;
    m.tick();
    expect(nodes.length).toBeGreaterThan(0);
    m.dispose();
  });
});
