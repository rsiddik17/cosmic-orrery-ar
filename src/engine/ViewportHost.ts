import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CelestialBodyId } from '../data/celestialBodies';
import { useAppStore, type AppMode } from '../store/useAppStore';
import { SolarSystemScene } from './SolarSystemScene';
import { AnnotationProjector, type AnnotationDomBinding } from './AnnotationProjector';
import { InteractionController } from './InteractionController';
import { StarfieldBackdrop, SHOOTING_STAR_COUNT } from './StarfieldBackdrop';
import { clamp, damp, dampAlpha, lerp } from './SpringMath';

const GRACE_WINDOW_MS = 1500;
export { SHOOTING_STAR_COUNT };

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * Caps WebGL pixel ratio adaptively so mobile GPUs sustain smooth 60fps
 * (especially while MindAR's TensorFlow.js tracker shares the mobile GPU).
 */
export function getOptimalPixelRatio(
  isMobile: boolean,
  mode: 'ar' | 'preview',
  devicePixelRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
): number {
  const cap = isMobile ? (mode === 'ar' ? 1.5 : 1.75) : 2;
  return Math.min(Math.max(1, devicePixelRatio), cap);
}

/**
 * Keeps full crisp HD (1280x720) video feed on both mobile & desktop webcams
 * so the camera never looks pixelated or cropped.
 */
export function getOptimalCameraConstraints(_isMobile: boolean): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
    },
  };
}

export function shouldSpawnOnTargetFound(mode: AppMode): boolean {
  return mode === 'scanning' || mode === 'orbit';
}

/**
 * Acquires the camera MediaStream ONCE (avoiding Android/iOS double-getUserMedia
 * hardware collisions) and preserves genuine NotAllowedError / NotFoundError.
 */
export async function acquireCameraStream(): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('Camera API unavailable', 'NotFoundError');
  }
  try {
    return await navigator.mediaDevices.getUserMedia(
      getOptimalCameraConstraints(isMobileDevice())
    );
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'NotFoundError') {
      throw err;
    }
    // Fallback to unconstrained video for devices/webcams that reject facingMode/resolution
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
  }
}

/**
 * Attaches an already-acquired MediaStream to MindAR's video element with explicit
 * iOS Safari / Android Chrome properties (muted=true, playsInline=true, zIndex=0, play()).
 */
export async function attachStreamToVideo(
  video: HTMLVideoElement,
  stream: MediaStream
): Promise<void> {
  video.setAttribute('autoplay', '');
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', 'true');
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.style.position = 'absolute';
  video.style.top = '0px';
  video.style.left = '0px';
  video.style.width = '100%';
  video.style.height = '100%';
  video.style.maxWidth = 'none';
  video.style.maxHeight = 'none';
  video.style.objectFit = 'cover';
  video.style.zIndex = '0';
  video.style.transform = 'none';

  const metadataReady = new Promise<void>((resolve) => {
    if (video.readyState >= 1 && video.videoWidth > 0) {
      resolve();
      return;
    }
    const onReady = () => {
      video.removeEventListener('loadedmetadata', onReady);
      resolve();
    };
    video.addEventListener('loadedmetadata', onReady);
  });

  video.srcObject = stream;
  await metadataReady;
  video.setAttribute('width', String(video.videoWidth || 640));
  video.setAttribute('height', String(video.videoHeight || 480));

  try {
    await video.play();
  } catch {
    // Some mobile browsers auto-start playback on srcObject; keep stream active
  }
}

interface MindARAnchorLike {
  group: THREE.Group;
  onTargetFound: (() => void) | null;
  onTargetLost: (() => void) | null;
}

interface MindARThreeLike {
  renderer: THREE.WebGLRenderer;
  cssRenderer?: { domElement: HTMLElement };
  scene: THREE.Scene;
  camera: THREE.Camera;
  video?: HTMLVideoElement;
  _startVideo?: () => Promise<void>;
  addAnchor(targetIndex: number): MindARAnchorLike;
  start(): Promise<void>;
  stop(): void;
}

export class ViewportHost {
  private readonly container: HTMLElement;
  private readonly solarSystem = new SolarSystemScene();
  private readonly projector = new AnnotationProjector();
  private readonly interaction: InteractionController;

  private annotationBindings: AnnotationDomBinding[] = [];
  private activeMode: 'none' | 'ar' | 'preview' = 'none';
  private startToken = 0;
  private pageHidden = false;
  private rafId: number | null = null;
  private lastTime = 0;

  // Preview mode resources
  private previewRenderer: THREE.WebGLRenderer | null = null;
  private previewCamera: THREE.PerspectiveCamera | null = null;
  private previewControls: OrbitControls | null = null;
  private previewStarfield: StarfieldBackdrop | null = null;

  // AR mode resources
  private mindar: MindARThreeLike | null = null;
  private arAnchor: MindARAnchorLike | null = null;
  private arStarfield: StarfieldBackdrop | null = null;
  private arBackdropAlpha = 0;
  private lastAppliedBackdropAlpha = -1;
  private targetTracked = false;
  private graceRemainingMs = 0;
  private hasAnchorPose = false;

  // Reusable pose decomposition buffers (zero per-frame allocations)
  private readonly targetPos = new THREE.Vector3();
  private readonly targetQuat = new THREE.Quaternion();
  private readonly targetScale = new THREE.Vector3();
  private readonly smoothPos = new THREE.Vector3();
  private readonly smoothQuat = new THREE.Quaternion();
  private readonly smoothScale = new THREE.Vector3(1, 1, 1);

  constructor(container: HTMLElement) {
    this.container = container;
    this.interaction = new InteractionController(container, {
      getCamera: () => this.getActiveCamera(),
      getInteractiveMeshes: () => this.solarSystem.getInteractiveMeshes(),
      isFocusMode: () => useAppStore.getState().appMode === 'focus',
      isArOrbitZoomable: () =>
        this.activeMode === 'ar' && useAppStore.getState().appMode !== 'focus',
      onTapBody: (bodyId: CelestialBodyId) => {
        const state = useAppStore.getState();
        if (state.appMode === 'quiz') {
          state.submitQuizAnswer(bodyId);
        } else if (state.appMode === 'orbit') {
          state.focusBody(bodyId);
        }
      },
      onTapDiscovery: (discoveryId) => {
        const state = useAppStore.getState();
        if (state.appMode === 'orbit') {
          state.openDiscovery(discoveryId);
          if (discoveryId === 'halley-comet') {
            this.solarSystem.triggerCometPulse();
          }
        } else if (
          state.appMode === 'focus' &&
          discoveryId === 'earth-moon' &&
          state.focusedBodyId === 'earth'
        ) {
          state.openDiscovery('earth-moon');
        }
      },
      onFocusDrag: (dx, dy) => this.solarSystem.applyFocusDrag(dx, dy),
      onFocusZoomDelta: (mult) => this.solarSystem.applyFocusZoomDelta(mult),
      onOrbitZoomDelta: (mult) => this.solarSystem.applyOrbitZoomDelta(mult),
    });

    window.addEventListener('resize', this.handleResize);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  registerAnnotationBindings(bindings: AnnotationDomBinding[]): void {
    this.annotationBindings = bindings;
  }

  zoomActiveView(multiplier: number): void {
    const mode = useAppStore.getState().appMode;
    if (mode === 'focus') {
      this.solarSystem.applyFocusZoomDelta(multiplier);
      return;
    }
    if (this.activeMode === 'ar') {
      this.solarSystem.applyOrbitZoomDelta(multiplier);
      return;
    }
    if (this.activeMode === 'preview' && this.previewCamera && this.previewControls) {
      // Dolly preview camera smoothly closer/further within OrbitControls bounds
      const dist = this.previewCamera.position.length();
      const nextDist = clamp(dist / multiplier, 1.25, 5.2);
      this.previewCamera.position.setLength(nextDist);
      this.previewControls.update();
    }
  }

  private getActiveCamera(): THREE.Camera | null {
    if (this.activeMode === 'ar') return this.mindar?.camera ?? null;
    if (this.activeMode === 'preview') return this.previewCamera;
    return null;
  }

  async startAr(): Promise<void> {
    this.stopCurrentMode();
    const token = ++this.startToken;
    this.activeMode = 'ar';
    this.targetTracked = false;
    this.graceRemainingMs = 0;
    this.hasAnchorPose = false;

    const stream = await acquireCameraStream();
    if (token !== this.startToken) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    // Mount live camera preview immediately so user sees feed while MindAR loads & warms up
    const videoEl = document.createElement('video');
    this.container.appendChild(videoEl);
    await attachStreamToVideo(videoEl, stream);
    if (token !== this.startToken) {
      stream.getTracks().forEach((t) => t.stop());
      videoEl.remove();
      return;
    }

    const { MindARThree } = (await import(
      'mind-ar/dist/mindar-image-three.prod.js'
    )) as unknown as {
      MindARThree: new (opts: Record<string, unknown>) => MindARThreeLike;
    };
    if (token !== this.startToken) {
      stream.getTracks().forEach((t) => t.stop());
      videoEl.remove();
      return;
    }

    const mobile = isMobileDevice();
    const mindar = new MindARThree({
      container: this.container,
      imageTargetSrc: '/targets/orrery-marker.mind',
      maxTrack: 1,
      filterMinCF: 0.0003,
      filterBeta: 0.005,
      missTolerance: 8,
      warmupTolerance: 4,
      uiLoading: 'no',
      uiScanning: 'no',
      uiError: 'no',
    });

    // Reuse our already-running MediaStream & video element inside MindAR
    mindar.video = videoEl;
    mindar._startVideo = async () => {
      mindar.video = videoEl;
    };

    this.mindar = mindar;
    mindar.renderer.setPixelRatio(getOptimalPixelRatio(mobile, 'ar'));
    mindar.renderer.outputColorSpace = THREE.SRGBColorSpace;
    mindar.renderer.domElement.style.zIndex = '1';
    mindar.renderer.domElement.style.background = 'transparent';
    if (mindar.cssRenderer?.domElement) {
      // Unused CSS3DRenderer layer — hide completely to avoid extra DOM compositing cost
      mindar.cssRenderer.domElement.style.display = 'none';
      mindar.cssRenderer.domElement.style.pointerEvents = 'none';
    }

    // Decoupled scene graph: mount orreryRoot at scene root (matrix-copied from anchor)
    // and cameraInspectRoot + cosmic starfield backdrop directly to MindAR camera
    this.solarSystem.configureStageForMode('ar');
    mindar.scene.add(this.solarSystem.orreryRoot);
    mindar.scene.add(mindar.camera);
    mindar.camera.add(this.solarSystem.cameraInspectRoot);

    const arStarfield = new StarfieldBackdrop(mobile ? 420 : 720);
    arStarfield.configureScale(800);
    arStarfield.setOpacity(0);
    mindar.camera.add(arStarfield.group);
    this.arStarfield = arStarfield;
    this.arBackdropAlpha = 0;
    this.lastAppliedBackdropAlpha = -1;

    const anchor = mindar.addAnchor(0);
    this.arAnchor = anchor;

    anchor.onTargetFound = () => {
      const wasLost = !this.targetTracked && this.graceRemainingMs <= 0;
      const modeBeforeLock = useAppStore.getState().appMode;
      this.targetTracked = true;
      this.graceRemainingMs = GRACE_WINDOW_MS;
      useAppStore.getState().onMarkerFound();
      if (wasLost && shouldSpawnOnTargetFound(modeBeforeLock)) {
        this.solarSystem.startStaggeredSpawn();
      }
    };

    anchor.onTargetLost = () => {
      this.targetTracked = false;
      this.graceRemainingMs = GRACE_WINDOW_MS;
      useAppStore.getState().onMarkerLostGraceStart();
    };

    try {
      await mindar.start();
    } catch (err) {
      if (token === this.startToken) {
        this.stopCurrentMode();
      } else {
        this.cleanupMindarInstance(mindar);
      }
      throw err;
    }

    if (token !== this.startToken) {
      this.cleanupMindarInstance(mindar);
      return;
    }

    // Keep video visible at z-index 0 (above container bg, behind WebGL canvas at z-index 1)
    videoEl.style.zIndex = '0';
    videoEl.style.transform = 'none';

    // MindAR is warmed up and ready to scan
    if (useAppStore.getState().trackingStatus === 'initializing') {
      useAppStore.getState().setTrackingStatus('scanning');
    }

    this.lastTime = performance.now();
    mindar.renderer.setAnimationLoop(() => {
      if (this.pageHidden) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.tickAr(dt);
    });
  }

  private tickAr(dt: number): void {
    if (!this.mindar || !this.arAnchor) return;
    const state = useAppStore.getState();

    // Smoothly copy anchor pose into decoupled orreryRoot while tracked
    if (this.targetTracked) {
      this.arAnchor.group.updateMatrixWorld(true);
      this.arAnchor.group.matrixWorld.decompose(
        this.targetPos,
        this.targetQuat,
        this.targetScale
      );
      if (!this.hasAnchorPose) {
        this.smoothPos.copy(this.targetPos);
        this.smoothQuat.copy(this.targetQuat);
        this.smoothScale.copy(this.targetScale);
        this.hasAnchorPose = true;
      } else {
        const alpha = dampAlpha(14, dt);
        this.smoothPos.lerp(this.targetPos, alpha);
        this.smoothQuat.slerp(this.targetQuat, alpha);
        this.smoothScale.lerp(this.targetScale, alpha);
      }
      this.solarSystem.orreryRoot.position.copy(this.smoothPos);
      this.solarSystem.orreryRoot.quaternion.copy(this.smoothQuat);
      this.solarSystem.orreryRoot.scale.copy(this.smoothScale);
    }

    // 1.5s soft-fade grace window on tracking loss
    let orreryGraceAlpha = 0;
    if (this.targetTracked) {
      orreryGraceAlpha = 1;
    } else if (this.graceRemainingMs > 0) {
      this.graceRemainingMs = Math.max(0, this.graceRemainingMs - dt * 1000);
      orreryGraceAlpha = lerp(0.25, 0.85, this.graceRemainingMs / GRACE_WINDOW_MS);
      if (this.graceRemainingMs === 0) {
        useAppStore.getState().onMarkerLostGraceExpired();
      }
    }

    this.solarSystem.update(dt, state, orreryGraceAlpha);

    // Smoothly fade deep obsidian + twinkling starfield + 3 shooting stars behind tracked AR scene
    // when marker is locked or in Focus Mode (restores live camera feed when scanning/lost or toggled off)
    const showSpaceVeil =
      state.arSpaceBackdrop &&
      (state.appMode === 'focus' ||
        ((state.appMode === 'orbit' || (state.appMode === 'quiz' && !state.quiz?.trackingPaused)) &&
          (this.targetTracked || this.graceRemainingMs > 0)));
    this.arBackdropAlpha = damp(this.arBackdropAlpha, showSpaceVeil ? 1 : 0, 7, dt);
    if (Math.abs(this.arBackdropAlpha - this.lastAppliedBackdropAlpha) > 0.003) {
      this.lastAppliedBackdropAlpha = this.arBackdropAlpha;
      this.mindar.renderer.setClearColor(0x07090d, this.arBackdropAlpha);
    }
    if (this.arStarfield) {
      this.arStarfield.setOpacity(this.arBackdropAlpha);
      this.arStarfield.update(dt, performance.now());
    }

    this.mindar.renderer.render(this.mindar.scene, this.mindar.camera);

    if (state.appMode === 'focus' && state.focusSubMode === 'exploded') {
      this.updateAnnotations(this.mindar.camera);
    }
  }

  startPreview(): void {
    this.stopCurrentMode();
    this.activeMode = 'preview';

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    const mobile = isMobileDevice();
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(getOptimalPixelRatio(mobile, 'preview'));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x07090d, 1);
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    this.container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / Math.max(1, height), 0.05, 100);
    camera.position.set(0, 1.85, 3.15);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.25;
    controls.maxDistance = 5.2;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.12;

    // Shared deep-space Observatory starfield + 3 staggered shooting stars
    const previewStarfield = new StarfieldBackdrop(mobile ? 420 : 720);
    previewStarfield.configureScale(1);
    previewStarfield.setOpacity(1);
    scene.add(previewStarfield.group);

    this.solarSystem.configureStageForMode('preview');
    this.solarSystem.orreryRoot.position.set(0, 0, 0);
    this.solarSystem.orreryRoot.quaternion.identity();
    this.solarSystem.orreryRoot.scale.setScalar(1);
    scene.add(this.solarSystem.orreryRoot);
    scene.add(camera);
    camera.add(this.solarSystem.cameraInspectRoot);
    this.solarSystem.startStaggeredSpawn();

    this.previewRenderer = renderer;
    this.previewCamera = camera;
    this.previewControls = controls;
    this.previewStarfield = previewStarfield;

    this.lastTime = performance.now();
    const loop = (now: number) => {
      if (this.activeMode !== 'preview') return;
      this.rafId = requestAnimationFrame(loop);
      if (this.pageHidden) return;
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      const state = useAppStore.getState();
      controls.enabled = state.appMode !== 'focus';
      controls.update();

      previewStarfield.update(dt, now);

      this.solarSystem.update(dt, state, 1);
      renderer.render(scene, camera);

      if (state.appMode === 'focus' && state.focusSubMode === 'exploded') {
        this.updateAnnotations(camera);
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private updateAnnotations(camera: THREE.Camera): void {
    const anchors = this.solarSystem.getFocusedLayerAnchors();
    if (anchors.length === 0 || this.annotationBindings.length === 0) return;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.projector.updateDom(anchors, camera, this.annotationBindings, {
      width,
      height,
      safeTop: 76,
      safeBottom: width < 768 ? 195 : 130,
      safeRight: width >= 768 ? 344 : 14,
    });
  }

  private handleVisibilityChange = (): void => {
    this.pageHidden = typeof document !== 'undefined' && document.hidden;
    if (!this.pageHidden) {
      this.lastTime = performance.now();
    }
  };

  private cleanupMindarInstance(instance: MindARThreeLike): void {
    try {
      instance.renderer.setAnimationLoop(null);
      instance.stop();
    } catch {
      // Ignore stop errors if stream/controller was never fully initialized
    }
    // Nulling `video` triggers MindAR's internal `if (!video) return;` guard
    // so its non-removable window resize listener cannot throw after cleanup
    if (instance.video) {
      const stream = instance.video.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      instance.video.remove();
      instance.video = undefined;
    }
    instance.renderer.dispose();
  }

  private handleResize = (): void => {
    if (this.activeMode === 'preview' && this.previewRenderer && this.previewCamera) {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      this.previewCamera.aspect = width / Math.max(1, height);
      this.previewCamera.updateProjectionMatrix();
      this.previewRenderer.setSize(width, height);
    }
  };

  private stopCurrentMode(): void {
    this.startToken += 1;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    // Detach shared roots cleanly before disposing renderers
    this.solarSystem.orreryRoot.removeFromParent();
    this.solarSystem.cameraInspectRoot.removeFromParent();

    if (this.mindar) {
      this.cleanupMindarInstance(this.mindar);
      // Guarantee every webcam / phone MediaStreamTrack inside container is stopped
      const videos = this.container.querySelectorAll('video');
      videos.forEach((v) => {
        const stream = v.srcObject as MediaStream | null;
        stream?.getTracks().forEach((t) => t.stop());
        v.remove();
      });
      this.mindar = null;
      this.arAnchor = null;
    }

    if (this.arStarfield) {
      this.arStarfield.group.removeFromParent();
      this.arStarfield.dispose();
      this.arStarfield = null;
    }
    this.arBackdropAlpha = 0;

    if (this.previewControls) {
      this.previewControls.dispose();
      this.previewControls = null;
    }
    if (this.previewStarfield) {
      this.previewStarfield.dispose();
      this.previewStarfield = null;
    }
    if (this.previewRenderer) {
      this.previewRenderer.dispose();
      this.previewRenderer = null;
    }
    this.previewCamera = null;

    // Clear leftover canvases injected into host container
    this.container.innerHTML = '';
    this.activeMode = 'none';
  }

  stop(): void {
    this.stopCurrentMode();
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.interaction.dispose();
    this.stopCurrentMode();
    this.solarSystem.dispose();
  }
}
