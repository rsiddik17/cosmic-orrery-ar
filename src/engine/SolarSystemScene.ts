import * as THREE from 'three';
import { CELESTIAL_BODIES, type CelestialBodyId } from '../data/celestialBodies';
import type { AppState } from '../store/useAppStore';
import { PlanetEntity } from './PlanetEntity';
import { CometEntity } from './CometEntity';
import { ScaleComparator } from './ScaleComparator';
import { clamp, damp, easeOutEditorial, lerp, stepSpring, type SpringState } from './SpringMath';
import { clampOrbitZoom, clampZoom } from './InteractionController';

const SPAWN_DURATION_S = 0.52;
const SPAWN_STAGGER_S = 0.055;
const FOCUS_TRANSITION_S = 0.55;
const DEFAULT_INSPECT_RADIUS = 0.34;
const SATURN_INSPECT_RADIUS = 0.25;

export class SolarSystemScene {
  readonly orreryRoot = new THREE.Group();
  readonly orreryStage = new THREE.Group();
  readonly cameraInspectRoot = new THREE.Group();

  private readonly inspectPlanetHolder = new THREE.Group();
  private readonly entities = new Map<CelestialBodyId, PlanetEntity>();
  private readonly orderedEntities: PlanetEntity[] = [];
  private readonly hitMeshes: THREE.Object3D[] = [];
  private readonly comet = new CometEntity();
  private readonly scaleComparator: ScaleComparator;
  private readonly textureLoader: THREE.TextureLoader;

  private readonly sunLight: THREE.PointLight;
  private readonly ambientLight: THREE.HemisphereLight;
  private readonly inspectKeyLight: THREE.DirectionalLight;
  private readonly inspectFillLight: THREE.DirectionalLight;

  private elapsed = 0;
  private spawnTime = 0;
  private spawning = false;
  private attachedFocusId: CelestialBodyId | null = null;
  private focusProgress = 0;
  private explodeSpring: SpringState = { value: 0, velocity: 0 };
  private compareSpring: SpringState = { value: 0, velocity: 0 };

  private inspectRotY = 0;
  private inspectRotX = 0.14;
  private inspectVelY = 0;
  private inspectVelX = 0;
  private inspectZoom = 1.0;
  private targetZoom = 1.0;
  private baseOrreryScale = 1.35;
  private orbitZoom = 1.0;
  private targetOrbitZoom = 1.0;
  private lastFeedbackKey = '';
  private orreryVisibilityAlpha = 1;

  constructor(textureLoader: THREE.TextureLoader = new THREE.TextureLoader()) {
    this.textureLoader = textureLoader;
    // distance = 0, decay = 0 ensures consistent Sun illumination across both
    // Preview scale (~1.35x) and MindAR pixel-unit world scale (~516x)
    this.sunLight = new THREE.PointLight(0xfff4d8, 2.2, 0, 0);
    this.ambientLight = new THREE.HemisphereLight(0xdce6f5, 0x26221c, 0.82);
    this.orreryStage.add(this.sunLight, this.ambientLight);
    this.orreryRoot.add(this.orreryStage);

    // Studio key/fill lighting attached to cameraInspectRoot for detached Focus Mode
    this.inspectKeyLight = new THREE.DirectionalLight(0xfff5e0, 1.85);
    this.inspectKeyLight.position.set(-1.4, 1.2, 2.0);
    this.inspectFillLight = new THREE.DirectionalLight(0xa6bdd9, 0.65);
    this.inspectFillLight.position.set(1.6, -0.8, 1.2);
    this.cameraInspectRoot.add(this.inspectKeyLight, this.inspectFillLight);

    this.scaleComparator = new ScaleComparator(this.textureLoader);
    this.cameraInspectRoot.add(this.inspectPlanetHolder, this.scaleComparator.group);
    this.cameraInspectRoot.position.set(0, 0, -1.65);

    // Build all 9 celestial bodies with lightweight orbit-tier textures
    for (const body of CELESTIAL_BODIES) {
      const entity = new PlanetEntity(body);
      this.textureLoader.load(
        body.orbitTexturePath,
        (tex) => entity.explodedAssembly.upgradeSurfaceTexture(tex, 'orbit'),
        undefined,
        () => {}
      );
      if (body.id === 'earth') {
        entity.loadMoonTexture(this.textureLoader);
      }
      this.entities.set(body.id, entity);
      this.orderedEntities.push(entity);
      this.hitMeshes.push(entity.hitMesh);
      if (entity.moonHitMesh) {
        this.hitMeshes.push(entity.moonHitMesh);
      }
      this.orreryStage.add(entity.orbitPivot);
      if (entity.orbitRing) {
        this.orreryStage.add(entity.orbitRing);
      }
    }

    // Add clickable Halley's Comet sweeping through the Solar System
    this.orreryStage.add(this.comet.group);
    this.hitMeshes.push(this.comet.hitMesh);
  }

  configureStageForMode(mode: 'ar' | 'preview'): void {
    this.orbitZoom = 1.0;
    this.targetOrbitZoom = 1.0;
    if (mode === 'ar') {
      // Elevated slightly off the marker (+Z normal) with ~18deg ecliptic pitch
      // Larger default base scale (0.78) so the Solar System reads boldly on phone screens
      this.baseOrreryScale = 0.78;
      this.orreryStage.position.set(0, 0, 0.16);
      this.orreryStage.rotation.set(THREE.MathUtils.degToRad(72), 0, 0);
      this.orreryStage.scale.setScalar(this.baseOrreryScale);
      // MindAR uses near=10, far=100000 pixel-space projection; scale cameraInspectRoot
      // cleanly inside [10, 100000] so AR Focus Mode & annotations are never near-clipped
      this.cameraInspectRoot.position.set(0, 0, -165);
      this.cameraInspectRoot.scale.setScalar(100);
    } else {
      this.baseOrreryScale = 1.35;
      this.orreryStage.position.set(0, 0, 0);
      this.orreryStage.rotation.set(0, 0, 0);
      this.orreryStage.scale.setScalar(this.baseOrreryScale);
      this.cameraInspectRoot.position.set(0, 0, -1.65);
      this.cameraInspectRoot.scale.setScalar(1);
    }
  }

  startStaggeredSpawn(): void {
    this.spawning = true;
    this.spawnTime = 0;
    for (const entity of this.orderedEntities) {
      entity.orbitOffsetGroup.scale.setScalar(0.001);
      if (entity.orbitRing) entity.orbitRing.scale.setScalar(0.001);
    }
  }

  applyFocusDrag(dx: number, dy: number): void {
    this.inspectVelY = dx * 0.0085;
    this.inspectVelX = dy * 0.0065;
    this.inspectRotY += this.inspectVelY;
    this.inspectRotX = clamp(this.inspectRotX + this.inspectVelX, -1.05, 1.05);
  }

  applyFocusZoomDelta(multiplier: number): void {
    this.targetZoom = clampZoom(this.targetZoom * multiplier);
  }

  applyOrbitZoomDelta(multiplier: number): void {
    this.targetOrbitZoom = clampOrbitZoom(this.targetOrbitZoom * multiplier);
  }

  getInteractiveMeshes(): THREE.Object3D[] {
    return this.hitMeshes;
  }

  triggerCometPulse(): void {
    this.comet.triggerPulse();
  }

  getFocusedLayerAnchors(): THREE.Object3D[] {
    if (!this.attachedFocusId) return [];
    const entity = this.entities.get(this.attachedFocusId);
    return entity ? entity.explodedAssembly.layerAnchors : [];
  }

  private syncFocusAttachment(focusedId: CelestialBodyId | null): void {
    if (this.attachedFocusId === focusedId) return;

    // Detach previous focused planet back to its orbital slot
    if (this.attachedFocusId) {
      const prev = this.entities.get(this.attachedFocusId);
      if (prev) {
        prev.explodedAssembly.setExplodeProgress(0);
        prev.explodedAssembly.setHighlightedLayer(null);
        prev.setMoonVisible(true);
        prev.tiltGroup.scale.setScalar(1);
        prev.tiltGroup.position.set(0, 0, 0);
        prev.orbitOffsetGroup.add(prev.tiltGroup);
      }
    }

    this.attachedFocusId = focusedId;
    this.explodeSpring = { value: 0, velocity: 0 };
    this.compareSpring = { value: 0, velocity: 0 };
    this.inspectRotY = 0;
    this.inspectRotX = 0.14;
    this.inspectVelY = 0;
    this.inspectVelX = 0;
    this.inspectZoom = 1.0;
    this.targetZoom = 1.0;
    this.scaleComparator.setVisibleProgress(0);

    if (focusedId) {
      const next = this.entities.get(focusedId);
      if (next) {
        this.inspectPlanetHolder.add(next.tiltGroup);
        next.tiltGroup.position.set(0, 0, 0);
        next.upgradeDetailTexture(this.textureLoader);
        const targetRadius = focusedId === 'saturn' ? SATURN_INSPECT_RADIUS : DEFAULT_INSPECT_RADIUS;
        this.scaleComparator.configureForBody(next.body, targetRadius);
      }
    }
  }

  update(dt: number, state: AppState, orreryGraceAlpha = 1): void {
    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;

    this.syncFocusAttachment(state.appMode === 'focus' ? state.focusedBodyId : null);

    // Staggered spawn choreography (55ms interval, 520ms duration per body)
    if (this.spawning) {
      this.spawnTime += safeDt;
      let allDone = true;
      this.orderedEntities.forEach((entity, idx) => {
        const localT = (this.spawnTime - idx * SPAWN_STAGGER_S) / SPAWN_DURATION_S;
        const eased = easeOutEditorial(localT);
        if (localT < 1) allDone = false;
        const s = Math.max(0.001, eased);
        entity.orbitOffsetGroup.scale.setScalar(s);
        if (entity.orbitRing) entity.orbitRing.scale.setScalar(s);
      });
      if (allDone) this.spawning = false;
    }

    // Focus transition progress (550ms)
    const targetFocus = state.appMode === 'focus' ? 1 : 0;
    const focusDelta = safeDt / FOCUS_TRANSITION_S;
    this.focusProgress =
      targetFocus > this.focusProgress
        ? Math.min(1, this.focusProgress + focusDelta)
        : Math.max(0, this.focusProgress - focusDelta);
    const easedFocus = easeOutEditorial(this.focusProgress);

    // Frame-rate-independent exponential smoothing for AR/Orbit zoom & backdrop visibility
    this.orbitZoom = damp(this.orbitZoom, this.targetOrbitZoom, 12, safeDt);
    this.orreryStage.scale.setScalar(this.baseOrreryScale * this.orbitZoom);

    // Background solar system dims to 18% opacity during Focus Mode and fades on AR loss
    const targetOrreryAlpha =
      state.appMode === 'focus' ? lerp(1, 0.18, easedFocus) * orreryGraceAlpha : orreryGraceAlpha;
    this.orreryVisibilityAlpha = damp(this.orreryVisibilityAlpha, targetOrreryAlpha, 10, safeDt);
    this.orreryRoot.visible = this.orreryVisibilityAlpha > 0.02;

    // Effective orbit speed: 0 when paused, 0.25x during Quiz Mode
    const orbitMultiplier = !state.isPlaying
      ? 0
      : state.appMode === 'quiz'
        ? 0.25
        : state.orbitSpeed;

    // Trigger 3D quiz feedback ring once per new feedback event
    if (state.appMode === 'quiz' && state.quiz?.feedback) {
      const fb = state.quiz.feedback;
      const key = `${state.quiz.currentIndex}:${fb.selectedBodyId}`;
      if (key !== this.lastFeedbackKey) {
        this.lastFeedbackKey = key;
        this.entities.get(fb.selectedBodyId)?.triggerQuizFeedback(fb.isCorrect);
        if (!fb.isCorrect) {
          this.entities.get(fb.correctBodyId)?.triggerQuizFeedback(true);
        }
      }
    } else {
      this.lastFeedbackKey = '';
    }

    // Update all entities (skip hidden background bodies when orreryRoot is completely faded out)
    const orreryVisible = this.orreryRoot.visible;
    for (const entity of this.orderedEntities) {
      const isFocused = entity.body.id === this.attachedFocusId;
      if (!isFocused && !orreryVisible) continue;
      entity.update(safeDt, this.elapsed, orbitMultiplier, isFocused);
      entity.setOpacity(isFocused ? 1 : this.orreryVisibilityAlpha);
    }

    if (orreryVisible) {
      this.comet.update(safeDt, orbitMultiplier);
      this.comet.setOpacity(this.orreryVisibilityAlpha);
    }

    // Update detached camera-space Focus stage
    const showInspect = this.attachedFocusId !== null;
    this.cameraInspectRoot.visible = showInspect;

    if (showInspect && this.attachedFocusId) {
      const focused = this.entities.get(this.attachedFocusId);
      if (focused) {
        const isExploded = state.focusSubMode === 'exploded';
        const isCompare = state.focusSubMode === 'compare';

        this.explodeSpring = stepSpring(this.explodeSpring, isExploded ? 1 : 0, safeDt, 170, 24);
        this.compareSpring = stepSpring(this.compareSpring, isCompare ? 1 : 0, safeDt, 170, 24);

        focused.explodedAssembly.setExplodeProgress(this.explodeSpring.value);
        focused.explodedAssembly.setHighlightedLayer(isExploded ? state.activeLayerIndex : null);
        // Hide orbiting Moon on Earth when Exploded or vs Bulan Compare is open so it stays uncluttered
        focused.setMoonVisible(!isExploded && !isCompare);

        // Gentle rotational inertia & auto-align when opening exploded view
        this.inspectVelY *= Math.pow(0.08, safeDt);
        this.inspectVelX *= Math.pow(0.08, safeDt);
        this.inspectRotY += this.inspectVelY;
        this.inspectRotX = clamp(this.inspectRotX + this.inspectVelX, -1.05, 1.05);

        if (isExploded && Math.abs(this.inspectVelY) < 0.002) {
          this.inspectRotY = damp(this.inspectRotY, 0, 4.5, safeDt);
          this.inspectRotX = damp(this.inspectRotX, 0.12, 4.5, safeDt);
        }

        this.inspectZoom = damp(this.inspectZoom, this.targetZoom, 12, safeDt);

        const desiredRadius =
          this.attachedFocusId === 'saturn' ? SATURN_INSPECT_RADIUS : DEFAULT_INSPECT_RADIUS;
        const scaleFactor =
          (desiredRadius / focused.body.visual.orbitVisualRadius) *
          (0.65 + 0.35 * easedFocus) *
          this.inspectZoom;
        focused.tiltGroup.scale.setScalar(scaleFactor);

        // Shift slightly right when comparing with Earth/Moon on the left, or slightly left when exploded right
        const targetPosX = isCompare ? 0.14 : isExploded ? -0.06 : 0;
        this.inspectPlanetHolder.position.x = damp(
          this.inspectPlanetHolder.position.x,
          targetPosX,
          9,
          safeDt
        );
        this.inspectPlanetHolder.rotation.set(this.inspectRotX, this.inspectRotY, 0);

        this.scaleComparator.setVisibleProgress(this.compareSpring.value);
        this.scaleComparator.update(safeDt);
      }
    }
  }

  dispose(): void {
    for (const entity of this.orderedEntities) {
      entity.dispose();
    }
    this.comet.dispose();
    this.scaleComparator.dispose();
  }
}
