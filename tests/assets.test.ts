import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CELESTIAL_BODIES } from '../src/data/celestialBodies';

function fileSize(relPath: string): number {
  const abs = path.resolve(relPath);
  expect(fs.existsSync(abs), `Missing required asset: ${relPath}`).toBe(true);
  return fs.statSync(abs).size;
}

describe('Cosmic Orrery static AR and media assets', () => {
  it('provides compiled MindAR target (.mind) and A5 Landscape PNG + PDF marker sheets', () => {
    expect(fileSize('public/targets/orrery-marker.mind')).toBeGreaterThan(10_000);
    expect(fileSize('public/targets/orrery-marker-print.png')).toBeGreaterThan(50_000);
    expect(fileSize('public/targets/orrery-marker-print.pdf')).toBeGreaterThan(50_000);
  });

  it('provides dual-tier planet textures (plus Moon) and 9 Indonesian mp3 voice-overs', () => {
    let orbitBytes = fileSize('public/targets/orrery-marker.mind');
    orbitBytes += fileSize('public/textures/orbit/moon.jpg');
    expect(fileSize('public/textures/detail/moon.jpg')).toBeGreaterThan(5_000);

    for (const body of CELESTIAL_BODIES) {
      orbitBytes += fileSize(`public${body.orbitTexturePath}`);
      expect(fileSize(`public${body.detailTexturePath}`)).toBeGreaterThan(5_000);
      expect(fileSize(`public${body.audioPath}`)).toBeGreaterThan(4_000);
    }

    // Initial AR/orbit payload (orbit textures + .mind) must stay well under 4 MB
    expect(orbitBytes).toBeLessThan(4 * 1024 * 1024);
  });
});
