import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AudioManager, type AudioElementLike } from '../src/audio/AudioManager';
import { useAppStore } from '../src/store/useAppStore';

class FakeAudioElement implements AudioElementLike {
  src = '';
  muted = false;
  paused = true;
  currentTime = 0;
  preload = 'none';
  private listeners = new Map<string, Set<() => void>>();
  playImpl: () => Promise<void> = async () => {
    this.paused = false;
  };
  pauseSpy = vi.fn(() => {
    this.paused = true;
  });

  play(): Promise<void> {
    return this.playImpl();
  }

  pause(): void {
    this.pauseSpy();
  }

  addEventListener(event: string, cb: () => void): void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(cb);
  }

  removeEventListener(event: string, cb: () => void): void {
    this.listeners.get(event)?.delete(cb);
  }

  emit(event: string): void {
    this.listeners.get(event)?.forEach((cb) => cb());
  }
}

describe('AudioManager', () => {
  let fakeAudio: FakeAudioElement;
  let manager: AudioManager;

  beforeEach(() => {
    useAppStore.getState().resetAll();
    fakeAudio = new FakeAudioElement();
    manager = new AudioManager(() => fakeAudio);
  });

  afterEach(() => {
    manager.dispose();
    vi.restoreAllMocks();
  });

  it('unlocks audio safely once without throwing when AudioContext is absent', async () => {
    await expect(manager.unlock()).resolves.toBeUndefined();
    expect(fakeAudio.pauseSpy).toHaveBeenCalled();
  });

  it('plays planet narration mp3 and transitions status to idle on ended', async () => {
    await manager.playBody('earth');
    expect(fakeAudio.src).toContain('/audio/earth.mp3');
    expect(useAppStore.getState().narrationStatus).toBe('playing');

    fakeAudio.emit('ended');
    expect(useAppStore.getState().narrationStatus).toBe('idle');
  });

  it('cancels stale playback promise on rapid planet switching', async () => {
    let resolveFirst!: () => void;
    let calls = 0;
    fakeAudio.playImpl = () => {
      calls += 1;
      if (calls === 1) {
        return new Promise<void>((res) => {
          resolveFirst = () => {
            fakeAudio.paused = false;
            res();
          };
        });
      }
      fakeAudio.paused = false;
      return Promise.resolve();
    };

    const p1 = manager.playBody('earth');
    const p2 = manager.playBody('saturn');
    await p2;
    resolveFirst();
    await p1;

    expect(fakeAudio.src).toContain('/audio/saturn.mp3');
    expect(manager.getCurrentBodyId()).toBe('saturn');
    expect(useAppStore.getState().narrationStatus).toBe('playing');
  });

  it('auto-pauses active narration when browser tab becomes hidden', async () => {
    await manager.playBody('jupiter');
    expect(useAppStore.getState().narrationStatus).toBe('playing');

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(fakeAudio.paused).toBe(true);
    expect(useAppStore.getState().narrationStatus).toBe('paused');

    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });

  it('handles NotAllowedError gracefully without unhandled rejection', async () => {
    fakeAudio.playImpl = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));

    await expect(manager.playBody('mars')).resolves.toBeUndefined();
    expect(useAppStore.getState().narrationStatus).toBe('idle');
  });

  it('does not pause real narration if pending unlock() resolves after playBody() starts', async () => {
    let resolveUnlock!: () => void;
    let callCount = 0;
    fakeAudio.playImpl = () => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise<void>((res) => {
          resolveUnlock = res;
        });
      }
      fakeAudio.paused = false;
      return Promise.resolve();
    };

    const unlockPromise = manager.unlock();
    await manager.playBody('saturn');
    expect(useAppStore.getState().narrationStatus).toBe('playing');
    expect(fakeAudio.paused).toBe(false);

    resolveUnlock();
    await unlockPromise;

    expect(fakeAudio.paused).toBe(false);
    expect(useAppStore.getState().narrationStatus).toBe('playing');
  });

  it('ignores stale error events emitted while switching audio sources rapidly', async () => {
    await manager.playBody('jupiter');
    expect(useAppStore.getState().narrationStatus).toBe('playing');

    // Simulate a late error event from a superseded src (does not match current body src)
    const savedSrc = fakeAudio.src;
    fakeAudio.src = '/audio/earth.mp3';
    fakeAudio.emit('error');
    expect(useAppStore.getState().narrationStatus).toBe('playing');
    fakeAudio.src = savedSrc;
  });
});
