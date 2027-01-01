import { useEffect, useRef } from 'react';
import { getBodyById } from '../data/celestialBodies';
import { useAppStore } from '../store/useAppStore';
import type { AnnotationDomBinding } from '../engine/AnnotationProjector';

interface LayerAnnotationsOverlayProps {
  onRegisterBindings: (bindings: AnnotationDomBinding[]) => void;
}

export function LayerAnnotationsOverlay({
  onRegisterBindings,
}: LayerAnnotationsOverlayProps) {
  const appMode = useAppStore((s) => s.appMode);
  const focusedBodyId = useAppStore((s) => s.focusedBodyId);
  const focusSubMode = useAppStore((s) => s.focusSubMode);
  const activeLayerIndex = useAppStore((s) => s.activeLayerIndex);
  const setActiveLayerIndex = useAppStore((s) => s.setActiveLayerIndex);

  const isVisible = appMode === 'focus' && focusSubMode === 'exploded' && focusedBodyId !== null;
  const body = focusedBodyId ? getBodyById(focusedBodyId) : null;

  const tagRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lineRefs = useRef<(SVGPolylineElement | null)[]>([]);
  const dotRefs = useRef<(SVGCircleElement | null)[]>([]);
  const ringRefs = useRef<(SVGCircleElement | null)[]>([]);

  useEffect(() => {
    if (!isVisible || !body) {
      onRegisterBindings([]);
      return;
    }

    const bindings: AnnotationDomBinding[] = body.layers.map((_, idx) => ({
      tagEl: tagRefs.current[idx] ?? null,
      lineEl: lineRefs.current[idx] ?? null,
      dotEl: dotRefs.current[idx] ?? null,
      ringEl: ringRefs.current[idx] ?? null,
    }));
    onRegisterBindings(bindings);

    return () => {
      onRegisterBindings([]);
    };
  }, [isVisible, body, onRegisterBindings]);

  if (!isVisible || !body) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
      aria-label="Anotasi lapisan internal"
    >
      {/* Full-viewport 1px Solar Brass leader-line SVG layer */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        {body.layers.map((layer, idx) => {
          const isActive = activeLayerIndex === idx;
          return (
            <g key={layer.name}>
              <polyline
                ref={(el) => {
                  lineRefs.current[idx] = el;
                }}
                fill="none"
                stroke={isActive ? '#E5B869' : 'rgba(229, 184, 105, 0.65)'}
                strokeWidth={isActive ? 1.5 : 1}
                style={{ opacity: 0, transition: 'opacity 180ms ease' }}
              />
              <circle
                ref={(el) => {
                  ringRefs.current[idx] = el;
                }}
                r={5.5}
                fill="none"
                stroke="#E5B869"
                strokeWidth={1}
                style={{ opacity: 0 }}
              />
              <circle
                ref={(el) => {
                  dotRefs.current[idx] = el;
                }}
                r={2.5}
                fill="#E5B869"
                style={{ opacity: 0 }}
              />
            </g>
          );
        })}
      </svg>

      {/* Frosted glass clickable callout tags positioned directly via AnnotationProjector */}
      {body.layers.map((layer, idx) => {
        const isActive = activeLayerIndex === idx;
        return (
          <button
            key={layer.name}
            ref={(el) => {
              tagRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => setActiveLayerIndex(idx)}
            style={{
              opacity: 0,
              pointerEvents: 'none',
              willChange: 'transform',
            }}
            className={`glass-panel absolute left-0 top-0 max-w-[calc(50vw-22px)] rounded-[var(--radius-sm)] px-3 py-2 text-left transition-colors sm:max-w-[180px] ${
              isActive
                ? 'border-[var(--border-accent)] bg-[rgba(18,22,31,0.9)]'
                : 'hover:border-[var(--border-strong)]'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: layer.color }}
              />
              <span className="truncate text-[13px] font-semibold text-[var(--ink-primary)]">
                {layer.name}
              </span>
            </span>
            <span className="font-telemetry mt-0.5 block text-[11px] leading-snug text-[var(--ink-secondary)]">
              {layer.summary}
            </span>
          </button>
        );
      })}
    </div>
  );
}
