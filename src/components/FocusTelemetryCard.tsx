import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getBodyById } from '../data/celestialBodies';
import { computeCompareScale } from '../engine/SpringMath';
import { useAppStore } from '../store/useAppStore';
import { ChevronDownIcon, ReplayIcon } from './Icons';

interface FocusTelemetryCardProps {
  onReplayNarration: () => void;
}

export function FocusTelemetryCard({ onReplayNarration }: FocusTelemetryCardProps) {
  const appMode = useAppStore((s) => s.appMode);
  const focusedBodyId = useAppStore((s) => s.focusedBodyId);
  const focusSubMode = useAppStore((s) => s.focusSubMode);
  const narrationStatus = useAppStore((s) => s.narrationStatus);
  const showTranscript = useAppStore((s) => s.showTranscript);
  const toggleTranscript = useAppStore((s) => s.toggleTranscript);

  const [mobileCollapsed, setMobileCollapsed] = useState(false);

  // Auto-compact on small mobile screens when Exploded View opens so 3D layers stay unobstructed
  useEffect(() => {
    if (focusSubMode === 'exploded') {
      setMobileCollapsed(true);
    } else {
      setMobileCollapsed(false);
    }
  }, [focusSubMode, focusedBodyId]);

  if (appMode !== 'focus' || !focusedBodyId) return null;

  const body = getBodyById(focusedBodyId);
  const compareInfo = focusSubMode === 'compare' ? computeCompareScale(body) : null;

  return (
    <AnimatePresence mode="wait">
      <motion.aside
        key={body.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        aria-label={`Informasi ${body.nameId}`}
        className="pointer-events-auto fixed bottom-[148px] left-3 right-3 z-20 mx-auto max-w-[560px] md:bottom-auto md:left-auto md:right-5 md:top-1/2 md:mx-0 md:w-[320px] md:-translate-y-1/2"
      >
        <div className="glass-panel-strong rounded-[var(--radius-md)]">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: body.accentColor }}
                />
                <span className="micro-label">{body.subtitle}</span>
              </div>
              <h2 className="font-display mt-1 text-[var(--ink-primary)]">{body.nameId}</h2>
            </div>

            <button
              type="button"
              onClick={() => setMobileCollapsed((c) => !c)}
              aria-label={mobileCollapsed ? 'Buka detail telemetri' : 'Ciutkan detail telemetri'}
              aria-expanded={!mobileCollapsed}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] text-[var(--ink-primary)] transition-transform md:hidden"
            >
              <ChevronDownIcon
                width={17}
                height={17}
                className={`transition-transform duration-200 ${mobileCollapsed ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {/* Compare Scale Ratio Badge */}
          {compareInfo && (
            <div className="border-t border-[var(--border-hairline)] bg-[var(--accent-brass-soft)] px-4 py-2">
              <p className="font-telemetry text-[11px] tracking-[0.06em] text-[var(--accent-brass)]">
                {compareInfo.displayRatioLabel}
              </p>
            </div>
          )}

          {/* Collapsible body (always visible on md+ desktop) */}
          <div className={mobileCollapsed ? 'hidden md:block' : 'block'}>
            {/* 2x2 Hairline Telemetry Grid */}
            <dl className="grid grid-cols-2 border-t border-[var(--border-hairline)]">
              <div className="border-b border-r border-[var(--border-hairline)] px-4 py-3">
                <dt className="micro-label">DIAMETER</dt>
                <dd className="font-telemetry mt-1 text-sm text-[var(--ink-primary)]">
                  {body.telemetry.diameter}
                </dd>
              </div>
              <div className="border-b border-[var(--border-hairline)] px-4 py-3">
                <dt className="micro-label">JARAK MATAHARI</dt>
                <dd className="font-telemetry mt-1 text-sm text-[var(--ink-primary)]">
                  {body.telemetry.distanceFromSun}
                </dd>
              </div>
              <div className="border-r border-[var(--border-hairline)] px-4 py-3">
                <dt className="micro-label">SUHU</dt>
                <dd className="font-telemetry mt-1 text-sm text-[var(--ink-primary)]">
                  {body.telemetry.surfaceTemp}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="micro-label">PERIODE ORBIT</dt>
                <dd className="font-telemetry mt-1 text-sm text-[var(--ink-primary)]">
                  {body.telemetry.orbitalPeriod}
                </dd>
              </div>
            </dl>

            {/* Concise Curated Fact + Transcript Controls */}
            <div className="border-t border-[var(--border-hairline)] px-4 py-3.5">
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {body.fact}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleTranscript}
                  className="font-telemetry text-xs uppercase tracking-[0.12em] text-[var(--accent-brass)] transition-opacity hover:opacity-80"
                >
                  {showTranscript ? 'Tutup Transkrip' : 'Transkrip'}
                </button>

                {narrationStatus !== 'idle' && (
                  <button
                    type="button"
                    onClick={onReplayNarration}
                    className="inline-flex items-center gap-1.5 font-telemetry text-xs uppercase tracking-[0.1em] text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
                  >
                    <ReplayIcon width={14} height={14} />
                    <span>Ulangi</span>
                  </button>
                )}
              </div>

              {showTranscript && (
                <p className="mt-2.5 border-l border-[var(--border-accent)] pl-3 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                  {body.transcript}
                </p>
              )}
            </div>
          </div>
        </div>
      </motion.aside>
    </AnimatePresence>
  );
}
