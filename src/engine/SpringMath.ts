import type { CelestialBody } from '../data/celestialBodies';

export interface SpringState {
  value: number;
  velocity: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Frame-rate-independent exponential smoothing factor (1 - e^(-lambda * dt)).
 * Produces identical motion curves across 30fps, 60fps, and 120Hz displays.
 */
export function dampAlpha(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * Math.max(0, dt));
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, dampAlpha(lambda, dt));
}

export function easeOutEditorial(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Critically damped spring step (stiffness=170, damping=24 gives ~650ms settle).
 */
export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  stiffness = 170,
  damping = 24
): SpringState {
  const safeDt = Math.min(dt, 0.05);
  const displacement = state.value - target;
  const acceleration = -stiffness * displacement - damping * state.velocity;
  const nextVelocity = state.velocity + acceleration * safeDt;
  const nextValue = state.value + nextVelocity * safeDt;
  return { value: nextValue, velocity: nextVelocity };
}

export interface CompareScaleResult {
  referenceBodyId: 'earth' | 'moon';
  referenceNameId: string;
  /** Visual radius relative to a focused main planet of radius 1.0 */
  referenceVisualRadius: number;
  displayRatioLabel: string;
  isIllustrative: boolean;
}

function formatIdDecimal(value: number): string {
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');
  return rounded.replace('.', ',');
}

export function computeCompareScale(body: CelestialBody): CompareScaleResult {
  if (body.id === 'earth') {
    return {
      referenceBodyId: 'moon',
      referenceNameId: 'Bulan',
      referenceVisualRadius: 0.27,
      displayRatioLabel: 'Bulan = 0,27× diameter Bumi',
      isIllustrative: false,
    };
  }

  const ratio = body.earthDiameterRatio;
  // Earth radius relative to the focused body (where focused body = 1.0)
  const rawRelativeEarth = 1 / ratio;

  if (body.id === 'sun' || rawRelativeEarth < 0.06) {
    return {
      referenceBodyId: 'earth',
      referenceNameId: 'Bumi',
      referenceVisualRadius: 0.09,
      displayRatioLabel: `Skala ilustratif — asli ${formatIdDecimal(ratio)}× diameter Bumi`,
      isIllustrative: true,
    };
  }

  // Clamp very large reference Earth (e.g., Mercury 0.38x -> Earth is 2.63x larger) so both stay comfortably in frame
  const isClampedLarge = rawRelativeEarth > 1.55;
  const clampedRadius = clamp(rawRelativeEarth, 0.09, 1.55);
  return {
    referenceBodyId: 'earth',
    referenceNameId: 'Bumi',
    referenceVisualRadius: clampedRadius,
    displayRatioLabel: isClampedLarge
      ? `Skala ilustratif — asli ${formatIdDecimal(ratio)}× diameter Bumi`
      : `${formatIdDecimal(ratio)}× diameter Bumi`,
    isIllustrative: isClampedLarge,
  };
}
