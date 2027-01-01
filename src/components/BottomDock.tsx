import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore, type OrbitSpeed } from '../store/useAppStore';
import { PlanetStrip } from './PlanetStrip';
import {
  CompassStarIcon,
  LayersIcon,
  PauseIcon,
  PlayIcon,
  ScaleIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from './Icons';

interface BottomDockProps {
  onToggleNarration: () => void;
  onOrbitZoom?: (multiplier: number) => void;
}

const SPEEDS: readonly OrbitSpeed[] = [0.5, 1, 2.5];

export function BottomDock({ onToggleNarration, onOrbitZoom }: BottomDockProps) {
  const appMode = useAppStore((s) => s.appMode);
  const focusedBodyId = useAppStore((s) => s.focusedBodyId);
  const focusSubMode = useAppStore((s) => s.focusSubMode);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const orbitSpeed = useAppStore((s) => s.orbitSpeed);
  const narrationStatus = useAppStore((s) => s.narrationStatus);
  const togglePlay = useAppStore((s) => s.togglePlay);
  const setOrbitSpeed = useAppStore((s) => s.setOrbitSpeed);
  const setFocusSubMode = useAppStore((s) => s.setFocusSubMode);
  const startQuiz = useAppStore((s) => s.startQuiz);

  const visible = appMode === 'orbit' || appMode === 'focus';
  const compareLabel = focusedBodyId === 'earth' ? 'vs Bulan' : 'vs Bumi';

  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.nav
          key={appMode}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          aria-label="Kontrol Tata Surya"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3 safe-bottom"
        >
          {/* Quick one-thumb Zoom In / Zoom Out pill (works in AR Orbit, Preview & Focus Mode) */}
          {onOrbitZoom && (
            <div className="pointer-events-auto flex w-full max-w-[560px] justify-end">
              <div className="glass-pill inline-flex items-center p-1">
                <button
                  type="button"
                  onClick={() => onOrbitZoom(0.82)}
                  aria-label="Perkecil"
                  className="inline-flex h-[40px] w-[42px] items-center justify-center rounded-full text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-hover)] active:scale-95"
                >
                  <ZoomOutIcon width={18} height={18} />
                </button>
                <span className="h-4 w-px bg-[var(--border-hairline)]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onOrbitZoom(1.22)}
                  aria-label="Perbesar"
                  className="inline-flex h-[40px] w-[42px] items-center justify-center rounded-full text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-hover)] active:scale-95"
                >
                  <ZoomInIcon width={18} height={18} />
                </button>
              </div>
            </div>
          )}

          <div className="glass-panel pointer-events-auto w-full max-w-[560px] rounded-[var(--radius-md)]">
            {appMode === 'orbit' ? (
              <>
                <PlanetStrip />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-3 py-2.5">
                  {/* Play/Pause + Speed */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? 'Jeda orbit' : 'Putar orbit'}
                      className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-hairline)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
                    >
                      {isPlaying ? <PauseIcon width={17} height={17} /> : <PlayIcon width={17} height={17} />}
                    </button>

                    <div className="flex items-center rounded-[var(--radius-sm)] border border-[var(--border-hairline)] p-0.5">
                      {SPEEDS.map((spd) => {
                        const active = orbitSpeed === spd;
                        return (
                          <button
                            key={spd}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setOrbitSpeed(spd)}
                            className={`min-h-[38px] rounded-[6px] px-3 font-telemetry text-xs transition-colors ${
                              active
                                ? 'bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                            }`}
                          >
                            {spd}×
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quiz 3D CTA */}
                  <button
                    type="button"
                    onClick={() => startQuiz()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-brass-soft)] px-4 text-[13px] font-semibold text-[var(--accent-brass)] transition-colors hover:bg-[rgba(229,184,105,0.24)]"
                  >
                    <CompassStarIcon width={16} height={16} />
                    <span>Kuis 3D</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-3 gap-2 p-2.5">
                {/* Exploded View Toggle */}
                <button
                  type="button"
                  onClick={() => setFocusSubMode('exploded')}
                  aria-pressed={focusSubMode === 'exploded'}
                  className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[46px] sm:flex-row sm:gap-2 sm:text-[13px] ${
                    focusSubMode === 'exploded'
                      ? 'border-[var(--border-accent)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                      : 'border-[var(--border-hairline)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <LayersIcon width={17} height={17} />
                  <span>Struktur Internal</span>
                </button>

                {/* Earth / Moon Scale Comparison Toggle */}
                <button
                  type="button"
                  onClick={() => setFocusSubMode('compare')}
                  aria-pressed={focusSubMode === 'compare'}
                  className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[46px] sm:flex-row sm:gap-2 sm:text-[13px] ${
                    focusSubMode === 'compare'
                      ? 'border-[var(--border-accent)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                      : 'border-[var(--border-hairline)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <ScaleIcon width={17} height={17} />
                  <span>{compareLabel}</span>
                </button>

                {/* Voice-Over Narration Toggle with 4-bar waveform */}
                <button
                  type="button"
                  onClick={onToggleNarration}
                  aria-pressed={narrationStatus === 'playing'}
                  className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[46px] sm:flex-row sm:gap-2 sm:text-[13px] ${
                    narrationStatus === 'playing'
                      ? 'border-[var(--border-accent)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                      : 'border-[var(--border-hairline)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {narrationStatus === 'playing' ? (
                    <>
                      <span className="inline-flex h-4 items-end gap-[2.5px]" aria-hidden="true">
                        <span className="wave-bar h-full w-[2.5px] rounded-full bg-[var(--accent-brass)]" />
                        <span className="wave-bar h-full w-[2.5px] rounded-full bg-[var(--accent-brass)]" />
                        <span className="wave-bar h-full w-[2.5px] rounded-full bg-[var(--accent-brass)]" />
                        <span className="wave-bar h-full w-[2.5px] rounded-full bg-[var(--accent-brass)]" />
                      </span>
                      <span>Jeda</span>
                    </>
                  ) : (
                    <>
                      <PlayIcon width={15} height={15} />
                      <span>Narasi</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </motion.nav>
      )}
    </AnimatePresence>
  );
}
