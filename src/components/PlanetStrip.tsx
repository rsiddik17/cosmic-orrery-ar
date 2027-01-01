import { CELESTIAL_BODIES } from '../data/celestialBodies';
import { useAppStore } from '../store/useAppStore';

export function PlanetStrip() {
  const focusBody = useAppStore((s) => s.focusBody);

  return (
    <div
      className="no-scrollbar flex items-center gap-2 overflow-x-auto px-2.5 pb-2.5 pt-2"
      role="list"
      aria-label="Pilih benda langit"
    >
      {CELESTIAL_BODIES.map((body) => (
        <button
          key={body.id}
          type="button"
          onClick={() => focusBody(body.id)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[rgba(244,241,234,0.03)] px-3.5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--surface-hover)] active:scale-[0.97]"
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: body.accentColor }}
          />
          <span>{body.nameId}</span>
        </button>
      ))}
    </div>
  );
}
