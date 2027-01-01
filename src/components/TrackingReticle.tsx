import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function TrackingReticle() {
  const appMode = useAppStore((s) => s.appMode);
  const cameraSource = useAppStore((s) => s.cameraSource);
  const trackingStatus = useAppStore((s) => s.trackingStatus);
  const quizPaused = useAppStore((s) => s.quiz?.trackingPaused ?? false);
  const quizCompleted = useAppStore((s) => s.quiz?.completed ?? false);

  const visible =
    cameraSource === 'ar' &&
    (appMode === 'scanning' || (appMode === 'quiz' && quizPaused && !quizCompleted));

  const message =
    trackingStatus === 'initializing'
      ? 'Menyiapkan pelacakan kamera AR...'
      : quizPaused
        ? 'Marker terlepas — arahkan kembali untuk melanjutkan kuis'
        : 'Arahkan kamera ke Kartu Peta Bintang';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="tracking-reticle"
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.92 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center px-6"
        >
          {/* Four observatory corner brackets (28px, 2px stroke, Solar Brass) */}
          <div className="relative h-56 w-72 max-w-[82vw]">
            <span className="absolute left-0 top-0 h-[28px] w-[28px] border-l-2 border-t-2 border-[rgba(229,184,105,0.85)]" />
            <span className="absolute right-0 top-0 h-[28px] w-[28px] border-r-2 border-t-2 border-[rgba(229,184,105,0.85)]" />
            <span className="absolute bottom-0 left-0 h-[28px] w-[28px] border-b-2 border-l-2 border-[rgba(229,184,105,0.85)]" />
            <span className="absolute bottom-0 right-0 h-[28px] w-[28px] border-b-2 border-r-2 border-[rgba(229,184,105,0.85)]" />
            <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[rgba(229,184,105,0.65)]" />
          </div>

          <div className="glass-pill mt-6 px-5 py-2.5 text-center text-sm font-medium text-[var(--ink-primary)]">
            {message}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
