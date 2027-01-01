import { describe, it, expect } from 'vitest';
import { CELESTIAL_BODIES, getBodyById, type CelestialBodyId } from '../src/data/celestialBodies';
import {
  QUIZ_QUESTIONS,
  selectQuizRound,
  getObservatoryRank,
} from '../src/data/quizQuestions';

describe('celestialBodies dataset', () => {
  it('contains all 10 celestial bodies ordered from Sun to Pluto', () => {
    const expectedOrder: CelestialBodyId[] = [
      'sun',
      'mercury',
      'venus',
      'earth',
      'mars',
      'jupiter',
      'saturn',
      'uranus',
      'neptune',
      'pluto',
    ];
    expect(CELESTIAL_BODIES.map((b) => b.id)).toEqual(expectedOrder);
    CELESTIAL_BODIES.forEach((body, idx) => {
      expect(body.order).toBe(idx);
      expect(body.nameId.length).toBeGreaterThan(2);
      expect(body.subtitle.length).toBeGreaterThan(3);
      expect(body.telemetry.diameter.length).toBeGreaterThan(2);
      expect(body.telemetry.distanceFromSun.length).toBeGreaterThan(1);
      expect(body.telemetry.surfaceTemp.length).toBeGreaterThan(2);
      expect(body.telemetry.orbitalPeriod.length).toBeGreaterThan(2);
      expect(body.earthDiameterRatio).toBeGreaterThan(0);
      expect(body.fact.length).toBeGreaterThan(20);
      expect(body.audioPath).toBe(`/audio/${body.id}.mp3`);
      expect(body.orbitTexturePath).toBe(`/textures/orbit/${body.id}.jpg`);
      expect(body.detailTexturePath).toBe(`/textures/detail/${body.id}.jpg`);
      expect(body.transcript.length).toBeGreaterThan(40);
    });
  });

  it('defines 3 to 4 monotonically increasing internal layers ending at 1.0', () => {
    for (const body of CELESTIAL_BODIES) {
      expect(body.layers.length).toBeGreaterThanOrEqual(3);
      expect(body.layers.length).toBeLessThanOrEqual(4);
      let prevRatio = 0;
      for (const layer of body.layers) {
        expect(layer.radiusRatio).toBeGreaterThan(prevRatio);
        expect(layer.name.length).toBeGreaterThan(2);
        expect(layer.summary.length).toBeGreaterThan(5);
        prevRatio = layer.radiusRatio;
      }
      expect(prevRatio).toBeCloseTo(1.0, 2);
    }
  });

  it('has accurate earth and sun reference diameter ratios and lookup helper', () => {
    expect(getBodyById('earth').earthDiameterRatio).toBe(1);
    expect(getBodyById('sun').earthDiameterRatio).toBe(109);
    expect(getBodyById('jupiter').earthDiameterRatio).toBeCloseTo(11.2, 1);
    expect(getBodyById('saturn').visual.hasRings).toBe(true);
    expect(getBodyById('sun').visual.isEmissive).toBe(true);
  });
});

describe('quizQuestions bank', () => {
  it('provides at least 12 Indonesian questions with valid target celestial bodies', () => {
    const validIds = new Set(CELESTIAL_BODIES.map((b) => b.id));
    expect(QUIZ_QUESTIONS.length).toBeGreaterThanOrEqual(12);
    for (const q of QUIZ_QUESTIONS) {
      expect(validIds.has(q.targetBodyId)).toBe(true);
      expect(q.prompt.length).toBeGreaterThan(15);
      expect(q.explanation.length).toBeGreaterThan(15);
    }
  });

  it('selects 5 unique questions deterministically when rng is supplied', () => {
    let seed = 0.25;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const round = selectQuizRound(5, rng);
    expect(round).toHaveLength(5);
    expect(new Set(round.map((q) => q.id)).size).toBe(5);
  });

  it('computes observatory rank titles cleanly', () => {
    expect(getObservatoryRank(5, 5)).toBe('Astronom Utama');
    expect(getObservatoryRank(3, 5)).toBe('Navigator Orbit');
    expect(getObservatoryRank(1, 5)).toBe('Pengamat Pemula');
  });
});
