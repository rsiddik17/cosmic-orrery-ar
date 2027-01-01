import { useCallback, useEffect, useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { ViewportHost as ViewportHostType } from './engine/ViewportHost';
import type { AnnotationDomBinding } from './engine/AnnotationProjector';
import { audioManager } from './audio/AudioManager';
import { soundscape } from './audio/SoundscapeEngine';
import { useAppStore } from './store/useAppStore';
import { LandingGate } from './components/LandingGate';
import { TopTelemetryBar } from './components/TopTelemetryBar';
import { TrackingReticle } from './components/TrackingReticle';
import { BottomDock } from './components/BottomDock';
import { FocusTelemetryCard } from './components/FocusTelemetryCard';
import { LayerAnnotationsOverlay } from './components/LayerAnnotationsOverlay';
import { QuizOverlay } from './components/QuizOverlay';
import { DiscoveryToast } from './components/DiscoveryToast';

function formatCameraError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const detail = err instanceof Error && err.message ? ` (${name}: ${err.message})` : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Izin kamera ditolak oleh browser. Kamu tetap bisa menjelajahi seluruh Tata Surya lewat Mode 3D Preview.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Kamera tidak ditemukan pada perangkat ini. Gunakan Mode 3D Preview untuk eksplorasi langsung.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi, atau pakai Mode 3D Preview.';
  }
  return `Gagal mengaktifkan kamera AR${detail}. Pastikan halaman dibuka lewat HTTPS atau pakai Mode 3D Preview.`;
}

export function App() {
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<ViewportHostType | null>(null);
  const hostPromiseRef = useRef<Promise<ViewportHostType | null> | null>(null);
  const pendingAnnotationsRef = useRef<AnnotationDomBinding[]>([]);

  const appMode = useAppStore((s) => s.appMode);
  const cameraSource = useAppStore((s) => s.cameraSource);
  const focusedBodyId = useAppStore((s) => s.focusedBodyId);

  const ensureHost = useCallback(async (): Promise<ViewportHostType | null> => {
    if (hostRef.current) return hostRef.current;
    const el = viewportContainerRef.current;
    if (!el) return null;
    if (!hostPromiseRef.current) {
      hostPromiseRef.current = import('./engine/ViewportHost')
        .then(({ ViewportHost }) => {
          const currentEl = viewportContainerRef.current;
          if (!currentEl) return null;
          const host = new ViewportHost(currentEl);
          hostRef.current = host;
          if (pendingAnnotationsRef.current.length > 0) {
            host.registerAnnotationBindings(pendingAnnotationsRef.current);
          }
          return host;
        })
        .catch(() => null);
    }
    return hostPromiseRef.current;
  }, []);

  useEffect(() => {
    // Warm up the 3D engine chunk in background idle time so Landing opens instantaneously
    const timer = window.setTimeout(() => {
      void import('./engine/ViewportHost');
    }, 350);
    return () => {
      window.clearTimeout(timer);
      hostRef.current?.dispose();
      hostRef.current = null;
      hostPromiseRef.current = null;
      audioManager.stop();
    };
  }, []);

  // Stop voice-over automatically when leaving Focus Mode or switching planet
  useEffect(() => {
    audioManager.stop();
  }, [appMode, focusedBodyId]);

  // Trigger subtle procedural Observatory micro-SFX on meaningful state transitions
  useEffect(() => {
    const unsubscribe = useAppStore.subscribe((state, prev) => {
      if (state.focusedBodyId && state.focusedBodyId !== prev.focusedBodyId) {
        soundscape.playSelect();
      } else if (state.activeDiscoveryId && state.activeDiscoveryId !== prev.activeDiscoveryId) {
        soundscape.playSelect();
      }

      if (state.focusSubMode !== prev.focusSubMode && state.appMode === 'focus') {
        if (state.focusSubMode === 'exploded' || prev.focusSubMode === 'exploded') {
          soundscape.playExplode(state.focusSubMode === 'exploded');
        } else {
          soundscape.playToggle();
        }
      }

      if (
        (state.isPlaying !== prev.isPlaying || state.orbitSpeed !== prev.orbitSpeed) &&
        state.appMode === 'orbit'
      ) {
        soundscape.playToggle();
      }

      const nextFb = state.quiz?.feedback;
      const prevFb = prev.quiz?.feedback;
      if (nextFb && nextFb !== prevFb) {
        soundscape.playQuizResult(nextFb.isCorrect);
      }
    });
    return unsubscribe;
  }, []);

  const launchAr = useCallback(async () => {
    const host = await ensureHost();
    if (!host) return;
    try {
      await host.startAr();
    } catch (err) {
      useAppStore.getState().setCameraError(formatCameraError(err));
    }
  }, [ensureHost]);

  const handleStartAr = useCallback(() => {
    useAppStore.getState().enterArMode();
    void launchAr();
  }, [launchAr]);

  const handleStartPreview = useCallback(() => {
    useAppStore.getState().enterPreviewMode();
    void ensureHost().then((host) => host?.startPreview());
  }, [ensureHost]);

  const handleSwitchSource = useCallback(
    (next: 'ar' | 'preview') => {
      useAppStore.getState().switchCameraSource(next);
      if (next === 'preview') {
        void ensureHost().then((host) => host?.startPreview());
      } else {
        void launchAr();
      }
    },
    [ensureHost, launchAr]
  );

  const handleToggleNarration = useCallback(() => {
    const id = useAppStore.getState().focusedBodyId;
    if (!id) return;
    void audioManager.togglePlayPause(id);
  }, []);

  const handleReplayNarration = useCallback(() => {
    const id = useAppStore.getState().focusedBodyId;
    if (!id) return;
    void audioManager.replay(id);
  }, []);

  const handleRegisterAnnotations = useCallback((bindings: AnnotationDomBinding[]) => {
    pendingAnnotationsRef.current = bindings;
    hostRef.current?.registerAnnotationBindings(bindings);
  }, []);

  const handleOrbitZoom = useCallback((multiplier: number) => {
    soundscape.playToggle();
    hostRef.current?.zoomActiveView(multiplier);
  }, []);

  const isArLive = appMode !== 'landing' && cameraSource === 'ar';

  return (
    <main
      className={`relative h-[100dvh] w-full overflow-hidden text-[var(--ink-primary)] ${
        isArLive ? 'bg-transparent' : 'bg-[var(--bg-void)]'
      }`}
    >
      {/* Dedicated WebGL / MindAR mount container (isolated stacking context for video z-0 + canvas z-1) */}
      <div
        ref={viewportContainerRef}
        className="fixed inset-0 z-0 h-full w-full isolate overflow-hidden"
      />

      {/* Observatory Editorial HUD Overlay */}
      <AnimatePresence>
        {appMode === 'landing' && (
          <LandingGate onStartAr={handleStartAr} onStartPreview={handleStartPreview} />
        )}
      </AnimatePresence>

      <TopTelemetryBar onSwitchSource={handleSwitchSource} />
      <TrackingReticle />
      <DiscoveryToast />
      <LayerAnnotationsOverlay onRegisterBindings={handleRegisterAnnotations} />
      <FocusTelemetryCard onReplayNarration={handleReplayNarration} />
      <QuizOverlay />
      <BottomDock onToggleNarration={handleToggleNarration} onOrbitZoom={handleOrbitZoom} />
    </main>
  );
}
