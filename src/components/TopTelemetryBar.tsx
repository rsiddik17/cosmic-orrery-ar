import { useAppStore } from '../store/useAppStore';
import { audioManager } from '../audio/AudioManager';
import { soundscape } from '../audio/SoundscapeEngine';
import {
  ArrowLeftIcon,
  CameraIcon,
  CompassStarIcon,
  CubeIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './Icons';

interface TopTelemetryBarProps {
  onSwitchSource: (next: 'ar' | 'preview') => void;
}

export function TopTelemetryBar({ onSwitchSource }: TopTelemetryBarProps) {
  const appMode = useAppStore((s) => s.appMode);
  const cameraSource = useAppStore((s) => s.cameraSource);
  const trackingStatus = useAppStore((s) => s.trackingStatus);
  const isMuted = useAppStore((s) => s.isMuted);
  const arSpaceBackdrop = useAppStore((s) => s.arSpaceBackdrop);
  const exitFocus = useAppStore((s) => s.exitFocus);
  const exitQuiz = useAppStore((s) => s.exitQuiz);
  const toggleMute = useAppStore((s) => s.toggleMute);
  const toggleArSpaceBackdrop = useAppStore((s) => s.toggleArSpaceBackdrop);

  if (appMode === 'landing') return null;

  const isSubView = appMode === 'focus' || appMode === 'quiz';

  const handleBack = () => {
    audioManager.stop();
    if (appMode === 'focus') exitFocus();
    else if (appMode === 'quiz') exitQuiz();
  };

  const handleToggleMute = () => {
    toggleMute();
    audioManager.setMuted(!isMuted);
  };

  const statusLabel =
    cameraSource === 'preview'
      ? '3D PREVIEW'
      : trackingStatus === 'locked'
        ? 'AR LOCKED'
        : trackingStatus === 'grace'
          ? 'STABILIZING'
          : trackingStatus === 'initializing'
            ? 'MENYIAPKAN AR'
            : 'MEMINDAI MARKER';

  const dotColor =
    cameraSource === 'preview' || trackingStatus === 'locked'
      ? 'var(--status-locked)'
      : 'var(--status-scanning)';

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 safe-top sm:px-4">
      {/* Left slot: Back pill or Tracking Status pill */}
      <div className="pointer-events-auto min-w-0 shrink">
        {isSubView ? (
          <button
            type="button"
            onClick={handleBack}
            className="glass-pill inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-brass)] sm:min-h-[44px] sm:gap-2 sm:px-4 sm:text-sm"
          >
            <ArrowLeftIcon width={16} height={16} />
            <span>Orbit</span>
          </button>
        ) : (
          <div
            className="glass-pill inline-flex min-h-[42px] max-w-full items-center gap-2 px-3 sm:min-h-[44px] sm:gap-2.5 sm:px-4"
            role="status"
            aria-live="polite"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                trackingStatus === 'scanning' && cameraSource === 'ar' ? 'animate-pulse' : ''
              }`}
              style={{ backgroundColor: dotColor }}
            />
            <span className="font-telemetry truncate text-[11px] tracking-[0.1em] text-[var(--ink-primary)] sm:text-xs sm:tracking-[0.12em]">
              {statusLabel}
            </span>
          </div>
        )}
      </div>

      {/* Right slot: AR Cosmic Backdrop toggle + AR/3D mode toggle + Mute */}
      <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        {cameraSource === 'ar' && (
          <button
            type="button"
            onClick={() => {
              soundscape.playToggle();
              toggleArSpaceBackdrop();
            }}
            aria-pressed={arSpaceBackdrop}
            aria-label={arSpaceBackdrop ? 'Latar Ruang Angkasa aktif (klik untuk Latar Kamera)' : 'Latar Kamera aktif (klik untuk Latar Ruang Angkasa)'}
            className={`glass-pill inline-flex min-h-[42px] items-center gap-1.5 px-2.5 font-telemetry text-[11px] tracking-[0.06em] transition-colors sm:min-h-[44px] sm:px-3.5 sm:text-xs ${
              arSpaceBackdrop
                ? 'border-[var(--border-accent)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                : 'text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <CompassStarIcon width={14} height={14} />
            <span>{arSpaceBackdrop ? 'Angkasa' : 'Kamera'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSwitchSource(cameraSource === 'ar' ? 'preview' : 'ar')}
          aria-label={cameraSource === 'ar' ? 'Pindah ke 3D Preview' : 'Pindah ke Kamera AR'}
          className="glass-pill inline-flex min-h-[42px] items-center gap-1.5 px-2.5 font-telemetry text-[11px] tracking-[0.08em] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-brass)] sm:min-h-[44px] sm:gap-2 sm:px-4 sm:text-xs"
        >
          {cameraSource === 'ar' ? (
            <>
              <CubeIcon width={16} height={16} />
              <span>3D</span>
            </>
          ) : (
            <>
              <CameraIcon width={16} height={16} />
              <span>AR</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
          className="glass-pill inline-flex h-[42px] w-[42px] items-center justify-center text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] sm:h-[44px] sm:w-[44px]"
        >
          {isMuted ? <VolumeOffIcon width={17} height={17} /> : <VolumeOnIcon width={17} height={17} />}
        </button>
      </div>
    </header>
  );
}
