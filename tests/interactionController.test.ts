import { describe, it, expect } from 'vitest';
import { isTapGesture, clampZoom, clampOrbitZoom } from '../src/engine/InteractionController';

describe('InteractionController gesture rules', () => {
  it('classifies short small-movement pointer releases as taps and rejects drags or long presses', () => {
    expect(isTapGesture(3, 4, 120)).toBe(true); // dist 5 < 8, 120 < 300
    expect(isTapGesture(9, 0, 120)).toBe(false); // dist 9 >= 8
    expect(isTapGesture(0, 8, 100)).toBe(false); // dist 8 >= 8
    expect(isTapGesture(2, 2, 350)).toBe(false); // duration 350 >= 300
  });

  it('clamps focus zoom strictly within [0.75, 2.2] and AR orbit zoom within [0.55, 2.4]', () => {
    expect(clampZoom(0.4)).toBe(0.75);
    expect(clampZoom(3.5)).toBe(2.2);
    expect(clampZoom(1.4)).toBe(1.4);

    expect(clampOrbitZoom(0.2)).toBe(0.55);
    expect(clampOrbitZoom(4.0)).toBe(2.4);
    expect(clampOrbitZoom(1.5)).toBe(1.5);
  });
});
