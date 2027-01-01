import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore, type DiscoveryId } from '../store/useAppStore';

interface DiscoveryCardContent {
  accentDot: string;
  microLabel: string;
  title: string;
  metrics: readonly { label: string; value: string }[];
  fact: string;
  highlightToken?: string;
}

const DISCOVERY_DATA: Record<DiscoveryId, DiscoveryCardContent> = {
  'halley-comet': {
    accentDot: '#8CC9F5',
    microLabel: 'OBJEK MELINTAS · KOMET PERIODIK',
    title: 'Komet Halley (1P/Halley)',
    metrics: [
      { label: 'DIAMETER INTI', value: '~11 km' },
      { label: 'PERIODE ORBIT', value: '75–76 Tahun' },
      { label: 'KECEPATAN', value: '54,6 km/dtk' },
      { label: 'KOMPOSISI', value: 'Es, CO2 & Debu' },
    ],
    fact: 'Memiliki dua ekor sekaligus—ekor ion biru yang lurus menjauhi Matahari dan ekor debu keemasan yang melengkung lembut. Dijadwalkan kembali melintasi Tata Surya bagian dalam pada',
    highlightToken: '2061',
  },
  'earth-moon': {
    accentDot: '#D0D2D4',
    microLabel: 'SATELIT ALAMI · BUMI',
    title: 'Bulan (Luna)',
    metrics: [
      { label: 'DIAMETER', value: '3.474 km' },
      { label: 'JARAK DARI BUMI', value: '384.400 km' },
      { label: 'SUHU', value: '-173 s/d 127 °C' },
      { label: 'PERIODE ORBIT', value: '27,3 Hari' },
    ],
    fact: 'Satelit alami terbesar kelima di Tata Surya yang mengalami rotasi sinkron—selalu menghadapkan sisi yang sama ke Bumi—dan menjadi penggerak utama pasang surut samudra.',
  },
};

export function DiscoveryToast() {
  const activeDiscoveryId = useAppStore((s) => s.activeDiscoveryId);
  const closeDiscovery = useAppStore((s) => s.closeDiscovery);

  useEffect(() => {
    if (!activeDiscoveryId) return;
    const timer = window.setTimeout(() => {
      closeDiscovery();
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [activeDiscoveryId, closeDiscovery]);

  const card = activeDiscoveryId ? DISCOVERY_DATA[activeDiscoveryId] : null;

  return (
    <AnimatePresence mode="wait">
      {activeDiscoveryId && card && (
        <motion.aside
          key={activeDiscoveryId}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          aria-label={`Informasi ${card.title}`}
          className="pointer-events-none fixed inset-x-0 top-[74px] z-20 flex justify-center px-4 md:justify-end md:pr-5"
        >
          <div className="glass-panel-strong pointer-events-auto w-full max-w-[360px] rounded-[var(--radius-md)] border-[var(--border-accent)]">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-4 py-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: card.accentDot }}
                  />
                  <span className="micro-label text-[var(--accent-brass)]">
                    {card.microLabel}
                  </span>
                </div>
                <h3 className="font-display mt-1 text-[var(--ink-primary)]">{card.title}</h3>
              </div>

              <button
                type="button"
                onClick={closeDiscovery}
                aria-label={`Tutup informasi ${card.title}`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] font-telemetry text-sm text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              >
                ×
              </button>
            </div>

            {/* 2x2 Observatory Hairline Telemetry Grid */}
            <dl className="grid grid-cols-2 border-t border-[var(--border-hairline)]">
              {card.metrics.map((metric, idx) => (
                <div
                  key={metric.label}
                  className={`px-4 py-2.5 ${idx < 2 ? 'border-b' : ''} ${
                    idx % 2 === 0 ? 'border-r' : ''
                  } border-[var(--border-hairline)]`}
                >
                  <dt className="micro-label">{metric.label}</dt>
                  <dd className="font-telemetry mt-0.5 text-sm text-[var(--ink-primary)]">
                    {metric.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Curated Fact */}
            <div className="border-t border-[var(--border-hairline)] px-4 py-3">
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {card.fact}
                {card.highlightToken && (
                  <>
                    {' '}
                    <span className="font-telemetry text-[var(--accent-brass)]">
                      {card.highlightToken}
                    </span>
                    .
                  </>
                )}
              </p>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
