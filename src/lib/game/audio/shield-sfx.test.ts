import { test, expect } from 'bun:test';
import { createAudioEngine } from './sfx.js';

function mockContext() {
  const oscs: any[] = [];
  let noiseSources = 0;
  const gain = () => ({
    gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
    connect() {},
  });
  const ctx: any = {
    state: 'running',
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    createGain: gain,
    createOscillator() {
      const o = {
        type: 'sine',
        frequency: { value: 0 },
        detune: { value: 0 },
        connect() {},
        start() { o.started = true; },
        stop() {},
        started: false,
      };
      oscs.push(o as never);
      return o;
    },
    createBufferSource() { noiseSources++; return { buffer: null, connect() {}, start() {}, stop() {} }; },
    createBuffer() { return { getChannelData: () => new Float32Array(1) }; },
    createBiquadFilter: () => ({ type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    createStereoPanner: () => ({ pan: { value: 0 }, connect() {} }),
  };
  return { ctx, oscs, noise: () => noiseSources };
}

test('shield-hit clang: two oscillators near 1900 and 2650 Hz, no noise source', () => {
  const m = mockContext();
  const engine = createAudioEngine(() => m.ctx);
  engine.play({ type: 'shield-hit', x: 10, y: 1 });
  expect(m.oscs.length).toBe(2);
  const freqs = m.oscs.map((o) => o.frequency.value).sort((a, b) => a - b);
  expect(freqs).toEqual([1900, 2650]);
  expect(m.noise()).toBe(0);
});
