import * as THREE from 'three';
import type { CelestialBodyId } from '../data/celestialBodies';
import type { DiscoveryId } from '../store/useAppStore';
import { clamp } from './SpringMath';

export const TAP_MAX_DISTANCE_PX = 8;
export const TAP_MAX_DURATION_MS = 300;
export const FOCUS_ZOOM_MIN = 0.75;
export const FOCUS_ZOOM_MAX = 2.2;
export const ORBIT_ZOOM_MIN = 0.55;
export const ORBIT_ZOOM_MAX = 2.4;

export function isTapGesture(dx: number, dy: number, durationMs: number): boolean {
  const distance = Math.hypot(dx, dy);
  return distance < TAP_MAX_DISTANCE_PX && durationMs < TAP_MAX_DURATION_MS;
}

export function clampZoom(zoom: number): number {
  return clamp(zoom, FOCUS_ZOOM_MIN, FOCUS_ZOOM_MAX);
}

export function clampOrbitZoom(zoom: number): number {
  return clamp(zoom, ORBIT_ZOOM_MIN, ORBIT_ZOOM_MAX);
}

export interface InteractionCallbacks {
  getCamera: () => THREE.Camera | null;
  getInteractiveMeshes: () => THREE.Object3D[];
  isFocusMode: () => boolean;
  isArOrbitZoomable?: () => boolean;
  onTapBody: (bodyId: CelestialBodyId) => void;
  onTapDiscovery?: (discoveryId: DiscoveryId) => void;
  onFocusDrag: (dx: number, dy: number) => void;
  onFocusZoomDelta: (scaleMultiplier: number) => void;
  onOrbitZoomDelta?: (scaleMultiplier: number) => void;
}

export class InteractionController {
  private readonly target: HTMLElement;
  private readonly callbacks: InteractionCallbacks;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private activePointers = new Map<number, { x: number; y: number }>();
  private downX = 0;
  private downY = 0;
  private downTime = 0;
  private lastX = 0;
  private lastY = 0;
  private lastPinchDist = 0;
  private primaryPointerId: number | null = null;
  private lastHoverCheck = 0;

  constructor(target: HTMLElement, callbacks: InteractionCallbacks) {
    this.target = target;
    this.callbacks = callbacks;

    this.target.addEventListener('pointerdown', this.handlePointerDown);
    this.target.addEventListener('pointermove', this.handlePointerMove);
    this.target.addEventListener('pointerup', this.handlePointerUp);
    this.target.addEventListener('pointercancel', this.handlePointerCancel);
    this.target.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.activePointers.size === 1) {
      this.primaryPointerId = e.pointerId;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.downTime = performance.now();
    } else if (this.activePointers.size === 2) {
      this.primaryPointerId = null;
      this.lastPinchDist = this.getPinchDistance();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.activePointers.has(e.pointerId)) {
      // Desktop mouse hover feedback: show cursor:pointer over clickable 3D bodies/Moon/Comet
      if (e.pointerType === 'mouse') {
        const now = performance.now();
        if (now - this.lastHoverCheck > 65) {
          this.lastHoverCheck = now;
          this.updateHoverCursor(e.clientX, e.clientY);
        }
      }
      return;
    }
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const inFocus = this.callbacks.isFocusMode();
    const canOrbitZoom = !inFocus && Boolean(this.callbacks.isArOrbitZoomable?.());

    if (this.activePointers.size === 2) {
      const dist = this.getPinchDistance();
      if (this.lastPinchDist > 0 && dist > 0) {
        const mult = dist / this.lastPinchDist;
        if (inFocus) {
          this.callbacks.onFocusZoomDelta(mult);
        } else if (canOrbitZoom) {
          this.callbacks.onOrbitZoomDelta?.(mult);
        }
      }
      this.lastPinchDist = dist;
      return;
    }

    if (inFocus && this.primaryPointerId === e.pointerId) {
      this.target.style.cursor = 'grabbing';
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.callbacks.onFocusDrag(dx, dy);
    }
  };

  private updateHoverCursor(clientX: number, clientY: number): void {
    const camera = this.callbacks.getCamera();
    if (!camera) return;
    const rect = this.target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, camera);
    const hits = this.raycaster
      .intersectObjects(this.callbacks.getInteractiveMeshes(), false)
      .filter((hit) => hit.object.visible);

    const inFocus = this.callbacks.isFocusMode();
    const hitClickable = inFocus
      ? hits.some((h) => Boolean(h.object.userData.discoveryId))
      : hits.length > 0;

    this.target.style.cursor = hitClickable ? 'pointer' : inFocus ? 'grab' : 'default';
  }

  private handlePointerUp = (e: PointerEvent): void => {
    const wasPrimary = this.primaryPointerId === e.pointerId && this.activePointers.size === 1;
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
    if (!wasPrimary) return;

    this.primaryPointerId = null;
    const dx = e.clientX - this.downX;
    const dy = e.clientY - this.downY;
    const duration = performance.now() - this.downTime;

    if (!isTapGesture(dx, dy, duration)) return;

    this.raycastAt(e.clientX, e.clientY, this.callbacks.isFocusMode());
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.primaryPointerId === e.pointerId) {
      this.primaryPointerId = null;
    }
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    const inFocus = this.callbacks.isFocusMode();
    const canOrbitZoom = !inFocus && Boolean(this.callbacks.isArOrbitZoomable?.());
    if (!inFocus && !canOrbitZoom) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    if (inFocus) {
      this.callbacks.onFocusZoomDelta(factor);
    } else {
      this.callbacks.onOrbitZoomDelta?.(factor);
    }
  };

  private getPinchDistance(): number {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  private raycastAt(clientX: number, clientY: number, focusOnlyDiscovery = false): void {
    const camera = this.callbacks.getCamera();
    if (!camera) return;
    const rect = this.target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndc, camera);
    const hits = this.raycaster
      .intersectObjects(this.callbacks.getInteractiveMeshes(), false)
      .filter((hit) => hit.object.visible);
    if (hits.length === 0) return;

    // Prefer clickable satellite/comet discovery hits when directly targeted (e.g. Moon near Earth)
    const discoveryHit = hits.find((h) => Boolean(h.object.userData.discoveryId));
    if (focusOnlyDiscovery) {
      const discoveryId = discoveryHit?.object.userData.discoveryId as DiscoveryId | undefined;
      if (discoveryId) {
        this.callbacks.onTapDiscovery?.(discoveryId);
      }
      return;
    }

    if (discoveryHit && hits[0].object === discoveryHit.object) {
      const discoveryId = discoveryHit.object.userData.discoveryId as DiscoveryId;
      this.callbacks.onTapDiscovery?.(discoveryId);
      return;
    }

    const bodyId = hits[0].object.userData.bodyId as CelestialBodyId | undefined;
    if (bodyId) {
      this.callbacks.onTapBody(bodyId);
      return;
    }
    const discoveryId = discoveryHit?.object.userData.discoveryId as DiscoveryId | undefined;
    if (discoveryId) {
      this.callbacks.onTapDiscovery?.(discoveryId);
    }
  }

  dispose(): void {
    this.target.style.cursor = '';
    this.target.removeEventListener('pointerdown', this.handlePointerDown);
    this.target.removeEventListener('pointermove', this.handlePointerMove);
    this.target.removeEventListener('pointerup', this.handlePointerUp);
    this.target.removeEventListener('pointercancel', this.handlePointerCancel);
    this.target.removeEventListener('wheel', this.handleWheel);
  }
}
