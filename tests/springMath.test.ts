import { describe, it, expect } from 'vitest';
import { stepSpring, computeCompareScale, damp } from '../src/engine/SpringMath';
import { getBodyById } from '../src/data/celestialBodies';

describe('SpringMath', () => {
  it('converges critically damped spring to target within 0.8s without excess overshoot', () => {
    let state = { value: 0, velocity: 0 };
    let maxVal = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 48; i++) {
      state = stepSpring(state, 1, dt, 170, 24);
      if (state.value > maxVal) maxVal = state.value;
    }
    expect(Math.abs(state.value - 1)).toBeLessThan(0.01);
    expect(maxVal).toBeLessThanOrEqual(1.05);
  });

  it('compares Earth against Moon (0.27x) so Earth inspection stays meaningful', () => {
    const res = computeCompareScale(getBodyById('earth'));
    expect(res.referenceBodyId).toBe('moon');
    expect(res.isIllustrative).toBe(false);
    expect(res.displayRatioLabel).toContain('0,27×');
  });

  it('compares Jupiter accurately against Earth (11.2x)', () => {
    const res = computeCompareScale(getBodyById('jupiter'));
    expect(res.referenceBodyId).toBe('earth');
    expect(res.isIllustrative).toBe(false);
    expect(res.displayRatioLabel).toContain('11,2×');
  });

  it('clamps Sun comparison with illustrative minimum visible Earth sphere and 109x label', () => {
    const res = computeCompareScale(getBodyById('sun'));
    expect(res.referenceBodyId).toBe('earth');
    expect(res.isIllustrative).toBe(true);
    expect(res.referenceVisualRadius).toBeGreaterThanOrEqual(0.08);
    expect(res.displayRatioLabel).toContain('Skala ilustratif');
    expect(res.displayRatioLabel).toContain('109×');
  });

  it('marks clamped Mercury comparison as illustrative instead of silently understating Earth size', () => {
    const res = computeCompareScale(getBodyById('mercury'));
    expect(res.referenceBodyId).toBe('earth');
    expect(res.isIllustrative).toBe(true);
    expect(res.displayRatioLabel).toContain('Skala ilustratif');
    expect(res.displayRatioLabel).toContain('0,38×');
  });

  it('produces identical frame-rate-independent exponential damping at 30fps vs 60fps', () => {
    const oneStep30fps = damp(0, 10, 8, 1 / 30);
    const halfStep = damp(0, 10, 8, 1 / 60);
    const twoSteps60fps = damp(halfStep, 10, 8, 1 / 60);
    expect(twoSteps60fps).toBeCloseTo(oneStep30fps, 6);
  });
});
