import * as THREE from 'three';
import type { CelestialBody } from '../data/celestialBodies';
import { clamp } from './SpringMath';

export class ExplodedAssembly {
  readonly group = new THREE.Group();
  readonly fixedShell = new THREE.Group();
  readonly slidingShell = new THREE.Group();
  readonly coreGroup = new THREE.Group();
  readonly layerAnchors: THREE.Object3D[] = [];

  private readonly radius: number;
  private readonly outerMaterial: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  private readonly innerMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly extraMaterials: THREE.Material[] = [];
  private explodeProgress = 0;
  private currentTexture: THREE.Texture | null = null;
  private currentTextureTier: 'none' | 'orbit' | 'detail' = 'none';

  constructor(body: CelestialBody, radius: number, initialTexture?: THREE.Texture) {
    this.radius = radius;

    this.outerMaterial = body.visual.isEmissive
      ? new THREE.MeshBasicMaterial({
          color: 0xffffff,
          map: initialTexture ?? null,
          transparent: true,
          opacity: 1,
        })
      : new THREE.MeshStandardMaterial({
          color: initialTexture ? 0xffffff : new THREE.Color(body.accentColor),
          map: initialTexture ?? null,
          emissive: new THREE.Color('#E5B869'),
          emissiveIntensity: 0,
          roughness: 0.78,
          metalness: 0.04,
          transparent: true,
          opacity: 1,
        });

    // Two seamless outer hemispheres meeting along the YZ meridian plane (x = 0)
    // In Three.js SphereGeometry (x = -r * cos(phi) * sin(theta)):
    // Left half (x <= 0): phi in [-PI/2, PI/2]; Right half (x >= 0): phi in [PI/2, 3*PI/2]
    const leftGeo = new THREE.SphereGeometry(radius, 28, 18, -Math.PI * 0.5, Math.PI);
    const rightGeo = new THREE.SphereGeometry(radius, 28, 18, Math.PI * 0.5, Math.PI);
    this.geometries.push(leftGeo, rightGeo);

    const leftMesh = new THREE.Mesh(leftGeo, this.outerMaterial);
    const rightMesh = new THREE.Mesh(rightGeo, this.outerMaterial);
    this.fixedShell.add(leftMesh);
    this.slidingShell.add(rightMesh);

    // Cross-section flat cap disc inside the sliding hemisphere for solid thickness
    const outermost = body.layers[body.layers.length - 1];
    const capGeo = new THREE.CircleGeometry(radius * 0.996, 36);
    this.geometries.push(capGeo);
    const capMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(outermost.color).multiplyScalar(0.72),
      roughness: 0.85,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    this.extraMaterials.push(capMat);
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.rotation.y = Math.PI * 0.5;
    this.slidingShell.add(capMesh);

    // Concentric stepped internal layers (ordered core -> outer mantle)
    // Exposed dramatically inside the open cavity when slidingShell moves right
    const layers = body.layers;
    layers.forEach((layer, idx) => {
      const isOuterCrust = idx === layers.length - 1;
      const layerRadius = radius * (isOuterCrust ? 0.985 : layer.radiusRatio * 0.94);

      if (!isOuterCrust) {
        const innerGeo = new THREE.SphereGeometry(layerRadius, 22, 16);
        this.geometries.push(innerGeo);
        const innerMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(layer.color),
          emissive: new THREE.Color(layer.color),
          emissiveIntensity: idx === 0 ? 0.35 : 0.12,
          roughness: 0.65,
          metalness: 0.08,
          transparent: true,
          opacity: 1,
        });
        this.innerMaterials.push(innerMat);

        const mesh = new THREE.Mesh(innerGeo, innerMat);
        // Step each inner layer slightly forward (+X) as a museum cross-section relief
        const stepX = (layers.length - 1 - idx) * radius * 0.06;
        mesh.position.set(stepX, 0, 0);
        this.coreGroup.add(mesh);

        // Ring collar on the cut face for crisp geological stratum contrast
        const ringInner = idx === 0 ? 0 : layers[idx - 1].radiusRatio * radius * 0.94;
        const ringGeo = new THREE.RingGeometry(ringInner, layerRadius, 36);
        this.geometries.push(ringGeo);
        const ringMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(layer.color),
          emissive: new THREE.Color(layer.color),
          emissiveIntensity: 0.18,
          roughness: 0.72,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 1,
        });
        this.extraMaterials.push(ringMat);
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.y = Math.PI * 0.5;
        ringMesh.position.x = 0.002 * (idx + 1);
        this.coreGroup.add(ringMesh);
      }

      // 3D anchor node per layer for AnnotationProjector leader lines
      const anchor = new THREE.Object3D();
      const spreadY = ((idx / Math.max(1, layers.length - 1)) - 0.5) * radius * 1.15;
      const anchorX = isOuterCrust
        ? radius * 0.68
        : (layers.length - 1 - idx) * radius * 0.06 + layerRadius * 0.35;
      const anchorZ = radius * 0.25;
      anchor.position.set(anchorX, spreadY, anchorZ);
      if (isOuterCrust) {
        this.slidingShell.add(anchor);
      } else {
        this.coreGroup.add(anchor);
      }
      this.layerAnchors.push(anchor);
    });

    this.coreGroup.visible = false;
    this.group.add(this.fixedShell, this.coreGroup, this.slidingShell);
  }

  setExplodeProgress(t: number): void {
    const p = clamp(t, 0, 1);
    this.explodeProgress = p;

    const r = this.radius;
    this.slidingShell.position.set(p * r * 0.58, p * r * 0.05, p * r * 0.22);
    this.slidingShell.rotation.y = -p * 0.3;

    this.coreGroup.visible = p > 0.02;
    this.coreGroup.scale.setScalar(0.86 + p * 0.14);

    // Reveal cross-section cap smoothly once open
    const capMat = this.extraMaterials[0] as THREE.MeshStandardMaterial | undefined;
    if (capMat) {
      capMat.opacity = p;
    }
  }

  getExplodeProgress(): number {
    return this.explodeProgress;
  }

  setHighlightedLayer(index: number | null): void {
    this.innerMaterials.forEach((mat, idx) => {
      if (index === idx) {
        mat.emissiveIntensity = 0.62;
      } else {
        mat.emissiveIntensity = idx === 0 ? 0.35 : 0.12;
      }
    });

    const isOuterSelected = index !== null && index === this.layerAnchors.length - 1;
    if (this.outerMaterial instanceof THREE.MeshStandardMaterial) {
      this.outerMaterial.emissiveIntensity = isOuterSelected ? 0.28 : 0;
    }
  }

  setOpacity(opacity: number): void {
    this.outerMaterial.opacity = opacity;
    for (const m of this.innerMaterials) {
      m.opacity = opacity;
    }
    for (const m of this.extraMaterials) {
      if ('opacity' in m) {
        (m as THREE.MeshStandardMaterial).opacity = opacity * this.explodeProgress;
      }
    }
  }

  upgradeSurfaceTexture(
    texture: THREE.Texture,
    tier: 'orbit' | 'detail' = 'orbit'
  ): void {
    // Prevent slow orbit texture load from downgrading an already-loaded detail texture
    if (tier === 'orbit' && this.currentTextureTier === 'detail') {
      texture.dispose();
      return;
    }

    if (this.currentTexture && this.currentTexture !== texture) {
      this.currentTexture.dispose();
    }

    texture.colorSpace = THREE.SRGBColorSpace;
    this.currentTexture = texture;
    this.currentTextureTier = tier;
    this.outerMaterial.map = texture;
    if ('color' in this.outerMaterial) {
      this.outerMaterial.color.setHex(0xffffff);
    }
    this.outerMaterial.needsUpdate = true;
  }

  dispose(): void {
    if (this.currentTexture) {
      this.currentTexture.dispose();
      this.currentTexture = null;
    }
    for (const g of this.geometries) g.dispose();
    this.outerMaterial.dispose();
    for (const m of this.innerMaterials) m.dispose();
    for (const m of this.extraMaterials) m.dispose();
  }
}
