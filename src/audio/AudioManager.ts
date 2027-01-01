import { getBodyById, type CelestialBodyId } from '../data/celestialBodies';
import { useAppStore } from '../store/useAppStore';
import { soundscape } from './SoundscapeEngine';

export interface AudioElementLike {
  src: string;
  muted: boolean;
  paused: boolean;
  currentTime: number;
  preload: string;
  play(): Promise<void>;
  pause(): void;
  addEventListener(event: string, listener: () => void): void;
  removeEventListener(event: string, listener: () => void): void;
}

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function createBrowserAudio(): AudioElementLike {
  const el = new Audio();
  el.preload = 'none';
  el.setAttribute('playsinline', 'true');
  return el;
}

export class AudioManager {
  private audio: AudioElementLike | null = null;
  private audioContext: AudioContext | null = null;
  private unlocked = false;
  private currentBodyId: CelestialBodyId | null = null;
  private requestToken = 0;
  private readonly factory: () => AudioElementLike;
  private readonly handleEnded: () => void;
  private readonly handleError: () => void;
  private readonly handleVisibilityChange: () => void;

  private isEventForCurrentTrack(): boolean {
    if (!this.currentBodyId || !this.audio) return false;
    const expectedPath = getBodyById(this.currentBodyId).audioPath;
    return this.audio.src.endsWith(expectedPath);
  }

  constructor(factory: () => AudioElementLike = createBrowserAudio) {
    this.factory = factory;
    this.handleEnded = () => {
      if (!this.isEventForCurrentTrack()) return;
      soundscape.setDucked(false);
      useAppStore.getState().setNarrationStatus('idle');
    };
    this.handleError = () => {
      if (!this.isEventForCurrentTrack()) return;
      soundscape.setDucked(false);
      useAppStore.getState().setNarrationStatus('idle');
    };
    this.handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        if (this.audio && !this.audio.paused) {
          this.audio.pause();
          soundscape.setDucked(false);
          useAppStore.getState().setNarrationStatus('paused');
        }
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private ensureAudio(): AudioElementLike {
    if (!this.audio) {
      this.audio = this.factory();
      this.audio.preload = 'none';
      this.audio.muted = useAppStore.getState().isMuted;
      this.audio.addEventListener('ended', this.handleEnded);
      this.audio.addEventListener('error', this.handleError);
    }
    return this.audio;
  }

  getCurrentBodyId(): CelestialBodyId | null {
    return this.currentBodyId;
  }

  async unlock(): Promise<void> {
    if (this.unlocked) return;
    this.unlocked = true;

    const unlockToken = this.requestToken;
    const audio = this.ensureAudio();
    const prevMuted = audio.muted;
    try {
      audio.muted = true;
      audio.src = SILENT_WAV_DATA_URI;
      await audio.play();
    } catch {
      // Ignore unlock failures on headless/strict environments; real tap still retries
    } finally {
      // Do not clobber a real narration that started while unlock() was awaiting
      if (this.requestToken === unlockToken && this.currentBodyId === null) {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = prevMuted;
      }
    }

    if (typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          if (!this.audioContext) {
            this.audioContext = new AudioCtx();
          }
          if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
          }
          soundscape.unlockWithContext(this.audioContext);
        } catch {
          // Ignore AudioContext resume errors
        }
      }
    }
  }

  async playBody(id: CelestialBodyId): Promise<void> {
    const token = ++this.requestToken;
    const audio = this.ensureAudio();
    const body = getBodyById(id);

    audio.pause();
    audio.currentTime = 0;
    audio.muted = useAppStore.getState().isMuted;
    audio.src = body.audioPath;
    this.currentBodyId = id;

    try {
      await audio.play();
      if (token !== this.requestToken) {
        return;
      }
      soundscape.setDucked(true);
      useAppStore.getState().setNarrationStatus('playing');
    } catch {
      if (token === this.requestToken) {
        soundscape.setDucked(false);
        useAppStore.getState().setNarrationStatus('idle');
      }
    }
  }

  async togglePlayPause(id: CelestialBodyId): Promise<void> {
    const status = useAppStore.getState().narrationStatus;
    if (this.currentBodyId === id && this.audio) {
      if (status === 'playing' && !this.audio.paused) {
        this.audio.pause();
        soundscape.setDucked(false);
        useAppStore.getState().setNarrationStatus('paused');
        return;
      }
      if (status === 'paused') {
        const token = ++this.requestToken;
        try {
          this.audio.muted = useAppStore.getState().isMuted;
          await this.audio.play();
          if (token === this.requestToken) {
            soundscape.setDucked(true);
            useAppStore.getState().setNarrationStatus('playing');
          }
        } catch {
          if (token === this.requestToken) {
            soundscape.setDucked(false);
            useAppStore.getState().setNarrationStatus('idle');
          }
        }
        return;
      }
    }
    await this.playBody(id);
  }

  async replay(id: CelestialBodyId): Promise<void> {
    await this.playBody(id);
  }

  stop(): void {
    this.requestToken += 1;
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.currentBodyId = null;
    soundscape.setDucked(false);
    useAppStore.getState().setNarrationStatus('idle');
  }

  setMuted(muted: boolean): void {
    soundscape.setMuted(muted);
    if (this.audio) {
      this.audio.muted = muted;
    }
  }

  dispose(): void {
    this.stop();
    if (this.audio) {
      this.audio.removeEventListener('ended', this.handleEnded);
      this.audio.removeEventListener('error', this.handleError);
      this.audio = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (this.audioContext) {
      void this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
  }
}

export const audioManager = new AudioManager();
