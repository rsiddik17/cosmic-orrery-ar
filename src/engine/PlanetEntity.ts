import * as THREE from 'three';
import type { CelestialBody } from '../data/celestialBodies';
import { ExplodedAssembly } from './ExplodedAssembly';
import { createSunCoronaMaterial } from './shaders/sunCorona.glsl';
import { createAtmosphereMaterial } from './shaders/atmosphereRim.glsl';
import { createPlanetRingsMaterial } from './shaders/planetRings.glsl';

const SMALL_BODIES = new Set(['mercury', 'venus', 'earth', 'mars', 'pluto']);

export class PlanetEntity {
  readonly body: CelestialBody;
  readonly orbitPivot = new THREE.Group();
  readonly orbitOffsetGroup = new THREE.Group();
  readonly tiltGroup = new THREE.Group();
  readonly planetRoot = new THREE.Group();
  readonly explodedAssembly: ExplodedAssembly;
  readonly hitMesh: THREE.Mesh;
  readonly hitRadius: number;
  readonly orbitRing: THREE.LineLoop | null = null;
  readonly moonPivot: THREE.Group | null = null;
  readonly moonHitMesh: THREE.Mesh | null = null;
  private readonly moonMaterial: THREE.MeshStandardMaterial | null = null;
  private readonly moonOrbitLine: THREE.LineLoop | null = null;
  private moonTexture: THREE.Texture | null = null;

  private readonly coronaMaterial: THREE.ShaderMaterial | null = null;
  private readonly atmosphereMaterial: THREE.ShaderMaterial | null = null;
  private readonly ringsMaterial: THREE.ShaderMaterial | null = null;
  private readonly feedbackRing: THREE.Mesh;
  private readonly feedbackMaterial: THREE.MeshBasicMaterial;
  private readonly extraGeometries: THREE.BufferGeometry[] = [];
  private readonly extraMaterials: THREE.Material[] = [];

  private orbitAngle: number;
  private detailUpgraded = false;
  private feedbackTimer = 0;
  private lastOpacity = -1;

  constructor(body: CelestialBody, initialTexture?: THREE.Texture) {
    this.body = body;
    this.orbitAngle = body.visual.initialAngle;

    const r = body.visual.orbitVisualRadius;
    this.explodedAssembly = new ExplodedAssembly(body, r, initialTexture);
    this.planetRoot.add(this.explodedAssembly.group);

    // Axial tilt
    this.tiltGroup.rotation.z = THREE.MathUtils.degToRad(body.visual.axialTiltDeg);
    this.tiltGroup.add(this.planetRoot);

    // Optional Sun corona shader
    if (body.visual.isEmissive) {
      const coronaGeo = new THREE.SphereGeometry(r * 1.24, 32, 24);
      this.coronaMaterial = createSunCoronaMaterial();
      this.extraGeometries.push(coronaGeo);
      this.extraMaterials.push(this.coronaMaterial);
      this.tiltGroup.add(new THREE.Mesh(coronaGeo, this.coronaMaterial));
    }

    // Optional Fresnel atmosphere rim
    if (body.visual.hasAtmosphere && body.visual.atmosphereColor) {
      const atmoGeo = new THREE.SphereGeometry(r * 1.06, 32, 20);
      this.atmosphereMaterial = createAtmosphereMaterial(body.visual.atmosphereColor);
      this.extraGeometries.push(atmoGeo);
      this.extraMaterials.push(this.atmosphereMaterial);
      this.tiltGroup.add(new THREE.Mesh(atmoGeo, this.atmosphereMaterial));
    }

    // Optional Saturn / Uranus rings
    if (body.visual.hasRings && body.visual.ringInnerRatio && body.visual.ringOuterRatio) {
      const innerR = r * body.visual.ringInnerRatio;
      const outerR = r * body.visual.ringOuterRatio;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 72);
      this.ringsMaterial = createPlanetRingsMaterial(
        body.visual.ringColor ?? body.accentColor,
        innerR,
        outerR,
        body.id === 'saturn'
      );
      this.extraGeometries.push(ringGeo);
      this.extraMaterials.push(this.ringsMaterial);
      const ringMesh = new THREE.Mesh(ringGeo, this.ringsMaterial);
      ringMesh.rotation.x = Math.PI * 0.5;
      this.tiltGroup.add(ringMesh);
    }

    // Quiz / selection feedback pulse ring
    const fbGeo = new THREE.RingGeometry(r * 1.38, r * 1.54, 48);
    this.feedbackMaterial = new THREE.MeshBasicMaterial({
      color: 0x6bbf8e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.extraGeometries.push(fbGeo);
    this.extraMaterials.push(this.feedbackMaterial);
    this.feedbackRing = new THREE.Mesh(fbGeo, this.feedbackMaterial);
    this.feedbackRing.rotation.x = Math.PI * 0.5;
    this.orbitOffsetGroup.add(this.feedbackRing);

    // Padded invisible hit sphere (>= 2.25x visual radius for small inner planets & Pluto)
    const padFactor = body.id === 'pluto' ? 2.6 : SMALL_BODIES.has(body.id) ? 2.25 : 1.35;
    this.hitRadius = r * padFactor;
    const hitGeo = new THREE.SphereGeometry(this.hitRadius, 14, 12);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.extraGeometries.push(hitGeo);
    this.extraMaterials.push(hitMat);
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitMesh.userData.bodyId = body.id;
    this.orbitOffsetGroup.add(this.hitMesh);

    this.orbitOffsetGroup.add(this.tiltGroup);

    // Earth's orbiting Moon (revolving naturally around Earth on a 5.1deg inclined orbit)
    if (body.id === 'earth') {
      const moonOrbitRadius = r * 2.25;
      const moonRadius = r * 0.28;
      const moonTilt = new THREE.Group();
      moonTilt.rotation.z = THREE.MathUtils.degToRad(5.1);

      const moonPivot = new THREE.Group();
      const moonGeo = new THREE.SphereGeometry(moonRadius, 20, 16);
      const moonMat = new THREE.MeshStandardMaterial({
        color: 0xd0d2d4,
        roughness: 0.9,
        metalness: 0.02,
        transparent: true,
        opacity: 1,
      });
      this.extraGeometries.push(moonGeo);
      this.extraMaterials.push(moonMat);
      const moonMesh = new THREE.Mesh(moonGeo, moonMat);
      moonMesh.position.set(moonOrbitRadius, 0, 0);
      moonPivot.add(moonMesh);

      // Generous invisible hit sphere on Moon so tapping Moon opens its telemetry card cleanly
      const moonHitGeo = new THREE.SphereGeometry(moonRadius * 3.1, 12, 10);
      const moonHitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.extraGeometries.push(moonHitGeo);
      this.extraMaterials.push(moonHitMat);
      const moonHitMesh = new THREE.Mesh(moonHitGeo, moonHitMat);
      moonHitMesh.position.set(moonOrbitRadius, 0, 0);
      moonHitMesh.userData.discoveryId = 'earth-moon';
      moonPivot.add(moonHitMesh);
      this.moonHitMesh = moonHitMesh;

      // Subtle hairline lunar orbit ring around Earth
      const moonSegs = 64;
      const moonPts: THREE.Vector3[] = [];
      for (let i = 0; i < moonSegs; i++) {
        const a = (i / moonSegs) * Math.PI * 2;
        moonPts.push(new THREE.Vector3(Math.cos(a) * moonOrbitRadius, 0, Math.sin(a) * moonOrbitRadius));
      }
      const moonRingGeo = new THREE.BufferGeometry().setFromPoints(moonPts);
      const moonRingMat = new THREE.LineBasicMaterial({
        color: 0xf4f1ea,
        transparent: true,
        opacity: 0.24,
      });
      this.extraGeometries.push(moonRingGeo);
      this.extraMaterials.push(moonRingMat);
      const moonRing = new THREE.LineLoop(moonRingGeo, moonRingMat);

      moonTilt.add(moonPivot, moonRing);
      this.tiltGroup.add(moonTilt);
      this.moonPivot = moonPivot;
      this.moonMaterial = moonMat;
      this.moonOrbitLine = moonRing;
    }

    this.orbitOffsetGroup.position.set(body.visual.orbitDistance, 0, 0);
    this.orbitPivot.rotation.y = this.orbitAngle;
    this.orbitPivot.add(this.orbitOffsetGroup);

    // Thin Observatory hairline orbital ring
    if (body.visual.orbitDistance > 0) {
      const segs = 96;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(
            Math.cos(theta) * body.visual.orbitDistance,
            0,
            Math.sin(theta) * body.visual.orbitDistance
          )
        );
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: 0xf4f1ea,
        transparent: true,
        opacity: 0.16,
      });
      this.extraGeometries.push(orbitGeo);
      this.extraMaterials.push(orbitMat);
      this.orbitRing = new THREE.LineLoop(orbitGeo, orbitMat);
    }
  }

  update(dt: number, elapsed: number, orbitMultiplier: number, isFocused: boolean): void {
    if (this.coronaMaterial) {
      this.coronaMaterial.uniforms.uTime.value = elapsed;
    }

    if (!isFocused && orbitMultiplier !== 0 && this.body.visual.orbitSpeed !== 0) {
      this.orbitAngle += this.body.visual.orbitSpeed * orbitMultiplier * dt * 0.45;
      this.orbitPivot.rotation.y = this.orbitAngle;
    }

    // Gentle self-rotation when closed (paused slightly when exploded so layers stay readable)
    const explodeFactor = 1 - this.explodedAssembly.getExplodeProgress();
    if (explodeFactor > 0.05) {
      this.planetRoot.rotation.y += this.body.visual.rotationSpeed * dt * 0.55 * explodeFactor;
    }

    if (this.moonPivot && orbitMultiplier !== 0) {
      // Gentle, dignified orbital cadence (~13.6s per lunar orbit at 1x)
      this.moonPivot.rotation.y += dt * 0.46 * orbitMultiplier;
    }

    if (this.feedbackTimer > 0) {
      this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
      const pulse = Math.sin((1 - this.feedbackTimer / 1.1) * Math.PI);
      this.feedbackMaterial.opacity = pulse * 0.85;
      const s = 1 + (1 - this.feedbackTimer / 1.1) * 0.35;
      this.feedbackRing.scale.setScalar(s);
    } else if (this.feedbackMaterial.opacity > 0) {
      this.feedbackMaterial.opacity = 0;
    }
  }

  setOpacity(opacity: number): void {
    if (Math.abs(opacity - this.lastOpacity) < 0.004) return;
    this.lastOpacity = opacity;
    this.explodedAssembly.setOpacity(opacity);
    if (this.coronaMaterial) this.coronaMaterial.uniforms.uOpacity.value = opacity;
    if (this.atmosphereMaterial) this.atmosphereMaterial.uniforms.uOpacity.value = opacity;
    if (this.ringsMaterial) this.ringsMaterial.uniforms.uOpacity.value = opacity;
    if (this.orbitRing) {
      (this.orbitRing.material as THREE.LineBasicMaterial).opacity = 0.16 * opacity;
    }
    if (this.moonMaterial) this.moonMaterial.opacity = opacity;
    if (this.moonOrbitLine) {
      (this.moonOrbitLine.material as THREE.LineBasicMaterial).opacity = 0.24 * opacity;
    }
  }

  setMoonVisible(visible: boolean): void {
    if (this.moonPivot) this.moonPivot.visible = visible;
    if (this.moonHitMesh) this.moonHitMesh.visible = visible;
    if (this.moonOrbitLine) this.moonOrbitLine.visible = visible;
  }

  loadMoonTexture(loader: THREE.TextureLoader): void {
    if (!this.moonMaterial) return;
    loader.load(
      '/textures/orbit/moon.jpg',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        this.moonTexture = tex;
        if (this.moonMaterial) {
          this.moonMaterial.map = tex;
          this.moonMaterial.color.setHex(0xffffff);
          this.moonMaterial.needsUpdate = true;
        }
      },
      undefined,
      () => {}
    );
  }

  triggerQuizFeedback(isCorrect: boolean): void {
    this.feedbackMaterial.color.setHex(isCorrect ? 0x6bbf8e : 0xd96b5c);
    this.feedbackTimer = 1.1;
  }

  upgradeDetailTexture(loader: THREE.TextureLoader): void {
    if (this.detailUpgraded) return;
    this.detailUpgraded = true;
    loader.load(
      this.body.detailTexturePath,
      (tex) => {
        this.explodedAssembly.upgradeSurfaceTexture(tex, 'detail');
      },
      undefined,
      () => {
        // Keep orbit texture silently on load error
      }
    );
  }

  dispose(): void {
    this.explodedAssembly.dispose();
    if (this.moonTexture) {
      this.moonTexture.dispose();
      this.moonTexture = null;
    }
    for (const g of this.extraGeometries) g.dispose();
    for (const m of this.extraMaterials) m.dispose();
  }
}
