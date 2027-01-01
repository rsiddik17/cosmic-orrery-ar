import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SoundscapeEngine } from '../src/audio/SoundscapeEngine';

function createFakeAudioContext() {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const nodes: Array<{ type: string; stop?: ReturnType<typeof vi.fn>; start?: ReturnType<typeof vi.fn>; gain?: ReturnType<typeof param> }> = [];

  const ctx = {
    state: 'running' as AudioContextState,
    currentTime: 1.0,
    sampleRate: 44100,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    suspend: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(() => {
      const g = { gain: param(), connect: vi.fn(), disconnect: vi.fn() };
      nodes.push({ type: 'gain', gain: g.gain });
      return g;
    }),
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'sine',
        frequency: param(),
        detune: param(),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
      };
      nodes.push({ type: 'osc', start: osc.start, stop: osc.stop });
      return osc;
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: param(),
      Q: param(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    })),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
      };
      nodes.push({ type: 'buffer', start: src.start, stop: src.stop });
      return src;
    }),
  };

  return { ctx: ctx as unknown as AudioContext, nodes };
}

describe('SoundscapeEngine (procedural Web Audio ambient & micro-SFX)', () => {
  let engine: SoundscapeEngine;

  beforeEach(() => {
    engine = new SoundscapeEngine();
  });

  afterEach(() => {
    engine.dispose();
  });

  it('no-ops safely without throwing before AudioContext is unlocked', () => {
    expect(() => engine.playSelect()).not.toThrow();
    expect(() => engine.playExplode(true)).not.toThrow();
    expect(() => engine.playToggle()).not.toThrow();
    expect(() => engine.playQuizResult(true)).not.toThrow();
    expect(() => engine.setMuted(true)).not.toThrow();
    expect(() => engine.setDucked(true)).not.toThrow();
  });

  it('starts procedural deep-space ambient drone once on unlock and ducks smoothly during narration', () => {
    const { ctx } = createFakeAudioContext();
    engine.unlockWithContext(ctx);
    expect(engine.isAmbientRunning()).toBe(true);

    // Calling twice must not double-spawn oscillators
    const oscCallsAfterFirst = (ctx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length;
    engine.unlockWithContext(ctx);
    expect((ctx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      oscCallsAfterFirst
    );

    engine.setDucked(true);
    expect(engine.isDucked()).toBe(true);
    engine.setDucked(false);
    expect(engine.isDucked()).toBe(false);
  });

  it('synthesizes Observatory micro-SFX (select, explode, toggle, quiz) and respects mute', () => {
    const { ctx } = createFakeAudioContext();
    engine.unlockWithContext(ctx);

    const beforeOsc = (ctx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length;
    engine.playSelect();
    engine.playExplode(true);
    engine.playToggle();
    engine.playQuizResult(true);
    engine.playQuizResult(false);

    const afterOsc = (ctx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(afterOsc).toBeGreaterThan(beforeOsc + 6);

    // When muted, micro-SFX must not spawn new oscillators
    engine.setMuted(true);
    engine.playSelect();
    engine.playToggle();
    expect((ctx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length).toBe(afterOsc);
  });
});
