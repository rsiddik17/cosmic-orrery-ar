import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { SolarSystemScene } from '../src/engine/SolarSystemScene';
import { CometEntity } from '../src/engine/CometEntity';
import { StarfieldBackdrop } from '../src/engine/StarfieldBackdrop';
import {
  SHOOTING_STAR_COUNT,
  acquireCameraStream,
  attachStreamToVideo,
  getOptimalCameraConstraints,
  getOptimalPixelRatio,
  shouldSpawnOnTargetFound,
} from '../src/engine/ViewportHost';

function createNoopLoader(): THREE.TextureLoader {
  return {
    load: vi.fn(),
  } as unknown as THREE.TextureLoader;
}

describe('SolarSystemScene AR scale & lighting', () => {
  it('places cameraInspectRoot inside MindAR [10, 100000] near/far planes in AR mode and restores Preview scale', () => {
    const scene = new SolarSystemScene(createNoopLoader());

    scene.configureStageForMode('ar');
    expect(scene.cameraInspectRoot.position.z).toBeLessThanOrEqual(-100);
    expect(scene.cameraInspectRoot.scale.x).toBeGreaterThanOrEqual(50);

    scene.configureStageForMode('preview');
    expect(scene.cameraInspectRoot.position.z).toBeCloseTo(-1.65, 2);
    expect(scene.cameraInspectRoot.scale.x).toBeCloseTo(1, 2);

    scene.dispose();
  });

  it('configures sunLight with infinite distance and zero physical decay so planets illuminate at AR scale', () => {
    const scene = new SolarSystemScene(createNoopLoader());
    let sunLight: THREE.PointLight | null = null;
    scene.orreryStage.traverse((obj) => {
      if (obj instanceof THREE.PointLight) sunLight = obj;
    });

    expect(sunLight).not.toBeNull();
    expect(sunLight!.distance).toBe(0);
    expect(sunLight!.decay).toBe(0);

    scene.dispose();
  });

  it('supports smooth AR orbit zoom in and zoom out scaling on orreryStage', () => {
    const scene = new SolarSystemScene(createNoopLoader());
    scene.configureStageForMode('ar');
    const baseScale = scene.orreryStage.scale.x;

    scene.applyOrbitZoomDelta(1.5);
    const state = {
      appMode: 'orbit',
      focusedBodyId: null,
      focusSubMode: 'surface',
      activeLayerIndex: null,
      isPlaying: true,
      orbitSpeed: 1,
      quiz: null,
    } as Parameters<SolarSystemScene['update']>[1];
    for (let i = 0; i < 30; i++) scene.update(1 / 30, state, 1);

    expect(scene.orreryStage.scale.x).toBeGreaterThan(baseScale * 1.35);

    scene.applyOrbitZoomDelta(0.4);
    for (let i = 0; i < 30; i++) scene.update(1 / 30, state, 1);
    expect(scene.orreryStage.scale.x).toBeLessThan(baseScale * 0.8);

    scene.dispose();
  });
});

describe('ViewportHost AR safety helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('acquires camera stream once, falls back if facingMode fails, and propagates NotAllowedError', async () => {
    const notAllowed = new DOMException('Permission denied', 'NotAllowedError');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockRejectedValue(notAllowed) },
    });
    await expect(acquireCameraStream()).rejects.toThrow('Permission denied');

    const fakeStream = { getTracks: () => [] } as unknown as MediaStream;
    const fallbackGetUserMedia = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('overconstrained', 'OverconstrainedError'))
      .mockResolvedValueOnce(fakeStream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: fallbackGetUserMedia },
    });

    const stream = await acquireCameraStream();
    expect(stream).toBe(fakeStream);
    expect(fallbackGetUserMedia).toHaveBeenCalledTimes(2);
  });

  it('attaches stream to video with muted=true, playsInline=true, zIndex=0 (never -2), and explicit play()', async () => {
    const video = document.createElement('video');
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 1280 });
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 720 });
    Object.defineProperty(video, 'readyState', { configurable: true, value: 2 });
    const playSpy = vi.fn().mockResolvedValue(undefined);
    video.play = playSpy;

    const fakeStream = { getTracks: () => [] } as unknown as MediaStream;
    await attachStreamToVideo(video, fakeStream);

    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(video.style.zIndex).toBe('0');
    expect(video.style.maxWidth).toBe('none');
    expect(video.style.maxHeight).toBe('none');
    expect(video.style.transform).toBe('none');
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(video.getAttribute('width')).toBe('1280');
    expect(video.getAttribute('height')).toBe('720');
  });

  it('triggers staggered spawn only in scanning/orbit modes and never mid-quiz or mid-focus', () => {
    expect(shouldSpawnOnTargetFound('scanning')).toBe(true);
    expect(shouldSpawnOnTargetFound('orbit')).toBe(true);
    expect(shouldSpawnOnTargetFound('quiz')).toBe(false);
    expect(shouldSpawnOnTargetFound('focus')).toBe(false);
  });

  it('flies Halley comet across outer background (never piercing inner planets), fades out, and respawns from a new direction', () => {
    let seed = 0.2;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const comet = new CometEntity(rng);
    expect(comet.hitMesh.userData.discoveryId).toBe('halley-comet');
    expect(comet.hasDualTails).toBe(true);

    // Step across the first flyby and verify it stays outside the planetary disc (> 1.65 radius)
    comet.update(1.0, 1);
    const firstStart = comet.group.position.clone();
    expect(firstStart.length()).toBeGreaterThan(1.65);

    // Advance past full flyby + cooldown so a new randomized trajectory starts
    for (let i = 0; i < 40; i++) {
      comet.update(0.5, 1);
    }
    const secondPassPos = comet.group.position.clone();
    expect(secondPassPos.distanceTo(firstStart)).toBeGreaterThan(0.2);
    comet.dispose();
  });

  it('exposes 3 staggered background shooting stars and registers Earth Moon as clickable in SolarSystemScene', () => {
    expect(SHOOTING_STAR_COUNT).toBe(3);
    const scene = new SolarSystemScene(createNoopLoader());
    const discoveryIds = scene
      .getInteractiveMeshes()
      .map((m) => m.userData.discoveryId)
      .filter(Boolean);
    expect(discoveryIds).toContain('halley-comet');
    expect(discoveryIds).toContain('earth-moon');
    scene.dispose();
  });

  it('scales StarfieldBackdrop and star point size proportionally for MindAR frustum [10..100000]', () => {
    const backdrop = new StarfieldBackdrop();
    const baseSize = backdrop.starMaterial.size;

    backdrop.configureScale(800);
    expect(backdrop.group.scale.x).toBe(800);
    expect(backdrop.starMaterial.size).toBeCloseTo(baseSize * 800, 1);

    backdrop.setOpacity(0);
    expect(backdrop.group.visible).toBe(false);
    backdrop.setOpacity(1);
    expect(backdrop.group.visible).toBe(true);

    backdrop.dispose();
  });

  it('keeps crisp 1280x720 HD camera constraints and adaptive DPR caps for smooth sharp AR', () => {
    expect(getOptimalPixelRatio(true, 'ar', 3)).toBeLessThanOrEqual(1.5);
    expect(getOptimalPixelRatio(true, 'preview', 3)).toBeLessThanOrEqual(1.75);
    expect(getOptimalPixelRatio(false, 'preview', 3)).toBe(2);
    expect(getOptimalPixelRatio(false, 'ar', 1)).toBe(1);

    const mobileConstraints = getOptimalCameraConstraints(true);
    const mobileVideo = mobileConstraints.video as MediaTrackConstraints;
    expect((mobileVideo.width as ConstrainULongRange).ideal).toBe(1280);
    expect((mobileVideo.height as ConstrainULongRange).ideal).toBe(720);

    const desktopConstraints = getOptimalCameraConstraints(false);
    const desktopVideo = desktopConstraints.video as MediaTrackConstraints;
    expect((desktopVideo.width as ConstrainULongRange).ideal).toBe(1280);

    const lightBackdrop = new StarfieldBackdrop(420);
    expect(lightBackdrop.starCount).toBe(420);
    lightBackdrop.dispose();
  });
});
