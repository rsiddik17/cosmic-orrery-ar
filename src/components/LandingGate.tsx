import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import { audioManager } from '../audio/AudioManager';
import { CameraIcon, CubeIcon, DownloadIcon } from './Icons';

interface LandingGateProps {
  onStartAr: () => void;
  onStartPreview: () => void;
}

export function LandingGate({ onStartAr, onStartPreview }: LandingGateProps) {
  const cameraError = useAppStore((s) => s.cameraError);

  const handleStartAr = () => {
    void audioManager.unlock();
    onStartAr();
  };

  const handleStartPreview = () => {
    void audioManager.unlock();
    onStartPreview();
  };

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed inset-0 z-30 flex flex-col items-center justify-between overflow-y-auto bg-[var(--bg-void)] px-5 py-8 safe-top safe-bottom"
    >
      {/* Subtle architectural astrolabe background lines */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full opacity-[0.07]"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
      >
        <circle cx="500" cy="500" r="190" fill="none" stroke="#F4F1EA" strokeWidth="1" />
        <circle cx="500" cy="500" r="310" fill="none" stroke="#E5B869" strokeWidth="1" strokeDasharray="4 8" />
        <circle cx="500" cy="500" r="440" fill="none" stroke="#F4F1EA" strokeWidth="1" />
        <line x1="500" y1="20" x2="500" y2="980" stroke="#F4F1EA" strokeWidth="0.7" />
        <line x1="20" y1="500" x2="980" y2="500" stroke="#F4F1EA" strokeWidth="0.7" />
      </svg>

      {/* Top observatory stamp */}
      <header className="relative z-10 flex w-full max-w-lg items-center justify-between border-b border-[var(--border-hairline)] pb-3">
        <span className="micro-label text-[var(--ink-secondary)]">OBSERVATORIUM AR · SOL-09</span>
        <span className="micro-label">WEBAR ENCYCLOPEDIA</span>
      </header>

      {/* Central editorial hero */}
      <div className="relative z-10 my-auto flex w-full max-w-lg flex-col items-center py-8 text-center">
        <span className="micro-label mb-3 text-[var(--accent-brass)]">
          ENSIKLOPEDIA 3D INTERAKTIF TATA SURYA
        </span>
        <h1
          className="font-serif text-[clamp(2.75rem,9vw,4.5rem)] leading-[0.98] tracking-[-0.02em] text-[var(--ink-primary)]"
        >
          Cosmic Orrery
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--ink-secondary)]">
          Pindai Kartu Peta Bintang untuk memunculkan model 3D Tata Surya, membelah lapisan dalam
          planet, mendengarkan narasi astronomi, dan menguji pengetahuan lewat kuis interaktif.
        </p>

        {cameraError && (
          <div
            role="alert"
            className="mt-5 w-full rounded-[var(--radius-md)] border border-[rgba(217,107,92,0.45)] bg-[rgba(217,107,92,0.12)] px-4 py-3 text-left text-xs leading-relaxed text-[var(--ink-primary)]"
          >
            <p className="font-telemetry text-[11px] uppercase tracking-[0.12em] text-[var(--status-error)]">
              Kamera Tidak Tersedia
            </p>
            <p className="mt-1 text-[var(--ink-secondary)]">{cameraError}</p>
          </div>
        )}

        <div className="mt-7 flex w-full max-w-sm flex-col gap-3">
          <button
            type="button"
            onClick={handleStartAr}
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[var(--radius-pill)] bg-[var(--accent-brass)] px-6 py-3 text-sm font-semibold text-[var(--accent-brass-ink)] transition-transform duration-200 hover:brightness-105 active:scale-[0.985]"
          >
            <CameraIcon width={17} height={17} />
            Mulai Eksplorasi AR
          </button>

          <button
            type="button"
            onClick={handleStartPreview}
            className="glass-pill flex min-h-[46px] w-full items-center justify-center gap-2.5 px-6 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
          >
            <CubeIcon width={17} height={17} />
            Buka Mode 3D Preview (Tanpa Marker)
          </button>
        </div>
      </div>

      {/* Physical marker download strip */}
      <footer className="relative z-10 w-full max-w-lg border-t border-[var(--border-hairline)] pt-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-left">
            <p className="micro-label text-[var(--ink-secondary)]">KARTU MARKER PETA BINTANG</p>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Cetak A5/A4 kertas matte (tanpa laminasi glossy).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/targets/orrery-marker-print.pdf"
              download="cosmic-orrery-marker-A5.pdf"
              className="glass-pill inline-flex min-h-[38px] items-center gap-1.5 px-3.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-brass)]"
            >
              <DownloadIcon width={14} height={14} />
              Unduh PDF
            </a>
            <a
              href="/targets/orrery-marker-print.png"
              download="cosmic-orrery-marker-A5.png"
              className="glass-pill inline-flex min-h-[38px] items-center gap-1.5 px-3.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <DownloadIcon width={14} height={14} />
              PNG
            </a>
          </div>
        </div>
      </footer>
    </motion.section>
  );
}
