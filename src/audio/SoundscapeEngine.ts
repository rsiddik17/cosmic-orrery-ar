const AMBIENT_NORMAL_GAIN = 0.042;
const AMBIENT_DUCKED_GAIN = 0.008;

/**
 * Procedural Observatory Web Audio synthesizer (0 KB external audio assets).
 * Generates a warm deep-space harmonic ambient drone (auto-ducked during voice-over)
 * and refined mechanical/crystalline micro-SFX for tactile AR interactions.
 */
export class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientRunning = false;
  private muted = false;
  private ducked = false;
  private readonly handleVisibilityChange: () => void;

  constructor() {
    this.handleVisibilityChange = () => {
      if (!this.ctx || typeof document === 'undefined') return;
      if (document.hidden) {
        if (this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      } else if (!this.muted && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  unlockWithContext(ctx: AudioContext): void {
    if (this.ctx !== ctx) {
      this.stopAmbient();
      this.ctx = ctx;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 1, ctx.currentTime);
      this.masterGain.connect(ctx.destination);
    }
    this.startAmbient();
  }

  isAmbientRunning(): boolean {
    return this.ambientRunning;
  }

  isDucked(): boolean {
    return this.ducked;
  }

  private startAmbient(): void {
    if (this.ambientRunning || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(0.8, now);

    // Slow cosmic breathing LFO modulating filter cutoff gently (0.065 Hz)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.065, now);
    lfoGain.gain.setValueAtTime(65, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const ambientGain = ctx.createGain();
    ambientGain.gain.setValueAtTime(0.0001, now);
    ambientGain.gain.linearRampToValueAtTime(
      this.ducked ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN,
      now + 1.4
    );

    filter.connect(ambientGain);
    ambientGain.connect(this.masterGain);

    // Warm A1-E2-A2 observatory harmonic pad
    const partials: Array<{ freq: number; type: OscillatorType; gain: number; detune: number }> = [
      { freq: 55.0, type: 'sine', gain: 0.55, detune: 0 },
      { freq: 82.41, type: 'triangle', gain: 0.22, detune: 4 },
      { freq: 110.0, type: 'sine', gain: 0.28, detune: -3 },
    ];

    const created: AudioNode[] = [filter, lfo, lfoGain, ambientGain];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq, now);
      osc.detune.setValueAtTime(p.detune, now);
      g.gain.setValueAtTime(p.gain, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      created.push(osc, g);
    }

    lfo.start(now);
    this.ambientGain = ambientGain;
    this.ambientNodes = created;
    this.ambientRunning = true;
  }

  private stopAmbient(): void {
    for (const node of this.ambientNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.ambientNodes = [];
    this.ambientGain = null;
    this.ambientRunning = false;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.04);
  }

  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    this.ambientGain.gain.setTargetAtTime(
      ducked ? AMBIENT_DUCKED_GAIN : AMBIENT_NORMAL_GAIN,
      now,
      0.12
    );
  }

  private canPlaySfx(): boolean {
    return Boolean(this.ctx && this.masterGain && !this.muted);
  }

  /** Crisp observatory brass-optical chime on selecting a planet / Moon / Comet */
  playSelect(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const freqs = [587.33, 880.0]; // D5 -> A5 fifth
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.035);
      gain.gain.setValueAtTime(0.0001, now + i * 0.035);
      gain.gain.linearRampToValueAtTime(0.085 - i * 0.02, now + i * 0.035 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.035 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.035);
      osc.stop(now + i * 0.035 + 0.24);
    });
  }

  /** Soft mechanical observatory iris sweep when opening or closing Exploded View */
  playExplode(opening: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 0.28;

    // Soft filtered air whoosh
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = (Math.random() * 2 - 1) * 0.35;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(opening ? 300 : 900, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 940 : 280, now + duration);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.07, now + 0.06);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + duration);

    // Subtle harmonic brass resonance
    const tone = ctx.createOscillator();
    const toneGain = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(opening ? 392 : 523.25, now);
    tone.frequency.exponentialRampToValueAtTime(opening ? 523.25 : 349.23, now + 0.2);
    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    tone.connect(toneGain);
    toneGain.connect(this.masterGain);
    tone.start(now);
    tone.stop(now + 0.26);
  }

  /** Delicate low-latency mechanical tick for UI toggles (zoom, speed, compare) */
  playToggle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.04);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Warm crystal triad on correct Quiz answer, muted low pulse on incorrect */
  playQuizResult(isCorrect: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const notes = isCorrect ? [523.25, 659.25, 783.99] : [220, 174.61];
    const spacing = isCorrect ? 0.07 : 0.095;

    notes.forEach((freq, idx) => {
      const t = now + idx * spacing;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isCorrect ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(isCorrect ? 0.08 : 0.065, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (isCorrect ? 0.34 : 0.22));
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  dispose(): void {
    this.stopAmbient();
    if (this.masterGain) {
      this.masterGain.disconnect();
      this.masterGain = null;
    }
    this.ctx = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }
}

export const soundscape = new SoundscapeEngine();
