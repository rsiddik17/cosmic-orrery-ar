import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { ExplodedAssembly } from '../src/engine/ExplodedAssembly';
import { PlanetEntity } from '../src/engine/PlanetEntity';
import { getBodyById } from '../src/data/celestialBodies';

describe('ExplodedAssembly and PlanetEntity', () => {
  it('places fixedShell on x <= 0 and slidingShell on x >= 0 so exploding opens outward without collision', () => {
    const earth = getBodyById('earth');
    const assembly = new ExplodedAssembly(earth, 0.5);

    expect(assembly.layerAnchors).toHaveLength(earth.layers.length);

    assembly.group.updateMatrixWorld(true);
    const fixedBox = new THREE.Box3().setFromObject(assembly.fixedShell);
    const slidingClosedBox = new THREE.Box3().setFromObject(assembly.slidingShell);

    expect(fixedBox.max.x).toBeLessThanOrEqual(0.001);
    expect(slidingClosedBox.min.x).toBeGreaterThanOrEqual(-0.001);

    assembly.setExplodeProgress(1);
    assembly.group.updateMatrixWorld(true);
    const slidingOpenBox = new THREE.Box3().setFromObject(assembly.slidingShell);
    expect(assembly.slidingShell.position.x).toBeGreaterThan(0.15);
    expect(slidingOpenBox.min.x).toBeGreaterThan(fixedBox.max.x + 0.1);

    assembly.setExplodeProgress(0);
    expect(assembly.slidingShell.position.x).toBeCloseTo(0, 4);

    assembly.dispose();
  });

  it('highlights the outer shell when the outermost crust layer index is selected', () => {
    const earth = getBodyById('earth');
    const assembly = new ExplodedAssembly(earth, 0.5);

    const outerMesh = assembly.fixedShell.children[0] as THREE.Mesh;
    const outerMat = outerMesh.material as THREE.MeshStandardMaterial;
    expect(outerMat.emissiveIntensity).toBe(0);

    assembly.setHighlightedLayer(earth.layers.length - 1);
    expect(outerMat.emissiveIntensity).toBeGreaterThan(0.15);

    assembly.setHighlightedLayer(null);
    expect(outerMat.emissiveIntensity).toBe(0);

    assembly.dispose();
  });

  it('prevents slow orbit texture from overwriting detail texture and disposes replaced texture', () => {
    const earth = getBodyById('earth');
    const assembly = new ExplodedAssembly(earth, 0.5);
    const orbitTex = new THREE.Texture();
    const detailTex = new THREE.Texture();
    const orbitDispose = vi.spyOn(orbitTex, 'dispose');
    const detailDispose = vi.spyOn(detailTex, 'dispose');

    assembly.upgradeSurfaceTexture(orbitTex, 'orbit');
    assembly.upgradeSurfaceTexture(detailTex, 'detail');
    expect(orbitDispose).toHaveBeenCalledTimes(1);

    // Late orbit callback must NOT overwrite detail texture
    const lateOrbitTex = new THREE.Texture();
    const lateDispose = vi.spyOn(lateOrbitTex, 'dispose');
    assembly.upgradeSurfaceTexture(lateOrbitTex, 'orbit');
    expect(detailDispose).not.toHaveBeenCalled();
    expect(lateDispose).toHaveBeenCalledTimes(1);

    assembly.dispose();
    expect(detailDispose).toHaveBeenCalledTimes(1);
  });

  it('assigns padded invisible hit spheres (>= 2.2x visual radius) for small inner planets and Pluto', () => {
    for (const id of ['mercury', 'venus', 'earth', 'mars', 'pluto'] as const) {
      const body = getBodyById(id);
      const entity = new PlanetEntity(body);
      expect(entity.hitMesh.userData.bodyId).toBe(id);
      const hitRadius = entity.hitRadius;
      expect(hitRadius).toBeGreaterThanOrEqual(body.visual.orbitVisualRadius * 2.2 - 1e-6);
      entity.dispose();
    }
  });

  it('attaches a gentle-speed clickable orbiting Moon around Earth that pauses when orbit is paused', () => {
    const earthEntity = new PlanetEntity(getBodyById('earth'));
    expect(earthEntity.moonPivot).not.toBeNull();
    expect(earthEntity.moonHitMesh).not.toBeNull();
    expect(earthEntity.moonHitMesh!.userData.discoveryId).toBe('earth-moon');

    const initialRot = earthEntity.moonPivot!.rotation.y;
    earthEntity.update(1.0, 1.0, 1, false);
    const delta = earthEntity.moonPivot!.rotation.y - initialRot;
    // Gentle realistic pace (under 0.65 rad/s at 1x speed)
    expect(delta).toBeGreaterThan(0.2);
    expect(delta).toBeLessThan(0.65);

    // Must pause cleanly when orbitMultiplier is 0
    const pausedRot = earthEntity.moonPivot!.rotation.y;
    earthEntity.update(1.0, 2.0, 0, false);
    expect(earthEntity.moonPivot!.rotation.y).toBeCloseTo(pausedRot, 5);
    earthEntity.dispose();

    const marsEntity = new PlanetEntity(getBodyById('mars'));
    expect(marsEntity.moonPivot).toBeNull();
    expect(marsEntity.moonHitMesh).toBeNull();
    marsEntity.dispose();
  });
});

