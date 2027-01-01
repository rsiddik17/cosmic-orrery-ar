import * as THREE from 'three';
import type { CelestialBody } from '../data/celestialBodies';
import { computeCompareScale, clamp } from './SpringMath';

export class ScaleComparator {
  readonly group = new THREE.Group();
  private readonly sphereMesh: THREE.Mesh;
  private readonly sphereMaterial: THREE.MeshStandardMaterial;
  private readonly rulerLine: THREE.Line;
  private readonly rulerMaterial: THREE.LineBasicMaterial;
  private readonly textures = new Map<'earth' | 'moon', THREE.Texture>();
  private targetOffsetX = 0.55;
  private targetRadius = 0.2;

  constructor(loader?: THREE.TextureLoader) {
    const geo = new THREE.SphereGeometry(1, 28, 20);
    this.sphereMaterial = new THREE.MeshStandardMaterial({
      color: 0x5c94bd,
      roughness: 0.78,
      metalness: 0.05,
      transparent: true,
      opacity: 0,
    });
    this.sphereMesh = new THREE.Mesh(geo, this.sphereMaterial);

    const rulerGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.2, 0, 0),
      new THREE.Vector3(0.2, 0, 0),
    ]);
    this.rulerMaterial = new THREE.LineBasicMaterial({
      color: 0xe5b869,
      transparent: true,
      opacity: 0,
    });
    this.rulerLine = new THREE.Line(rulerGeo, this.rulerMaterial);

    this.group.add(this.sphereMesh, this.rulerLine);
    this.group.visible = false;

    if (loader) {
      this.loadRefTexture(loader, 'earth', '/textures/orbit/earth.jpg');
      this.loadRefTexture(loader, 'moon', '/textures/orbit/moon.jpg');
    }
  }

  private loadRefTexture(loader: THREE.TextureLoader, id: 'earth' | 'moon', url: string): void {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        this.textures.set(id, tex);
      },
      undefined,
      () => {}
    );
  }

  configureForBody(body: CelestialBody, focusedMainRadius: number): void {
    const scale = computeCompareScale(body);
    this.targetRadius = focusedMainRadius * scale.referenceVisualRadius;
    // Place reference sphere cleanly to the left of the focused planet
    this.targetOffsetX = -(focusedMainRadius + this.targetRadius + focusedMainRadius * 0.42);

    const tex = this.textures.get(scale.referenceBodyId);
    if (tex) {
      this.sphereMaterial.map = tex;
      this.sphereMaterial.color.setHex(0xffffff);
    } else {
      this.sphereMaterial.map = null;
      this.sphereMaterial.color.setHex(scale.referenceBodyId === 'moon' ? 0xc2c4c6 : 0x5c94bd);
    }
    this.sphereMaterial.needsUpdate = true;

    const posAttr = this.rulerLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, this.targetOffsetX + this.targetRadius * 1.1, -focusedMainRadius * 0.85, 0);
    posAttr.setXYZ(1, -focusedMainRadius * 0.95, -focusedMainRadius * 0.85, 0);
    posAttr.needsUpdate = true;
  }

  setVisibleProgress(t: number): void {
    const p = clamp(t, 0, 1);
    this.group.visible = p > 0.02;
    this.sphereMesh.position.set(this.targetOffsetX * p, -this.targetRadius * 0.15, 0);
    this.sphereMesh.scale.setScalar(Math.max(0.0001, this.targetRadius * p));
    this.sphereMaterial.opacity = p;
    this.rulerMaterial.opacity = p * 0.72;
  }

  update(dt: number): void {
    if (this.group.visible) {
      this.sphereMesh.rotation.y += dt * 0.45;
    }
  }

  dispose(): void {
    this.sphereMesh.geometry.dispose();
    this.sphereMaterial.dispose();
    this.rulerLine.geometry.dispose();
    this.rulerMaterial.dispose();
    for (const tex of this.textures.values()) tex.dispose();
  }
}
