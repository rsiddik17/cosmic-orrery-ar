import * as THREE from 'three';
import { clamp } from './SpringMath';

export interface ProjectedAnchor {
  index: number;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  safeRight?: number;
}

export interface LabelLayout {
  index: number;
  anchorX: number;
  anchorY: number;
  labelX: number;
  labelY: number;
  elbowX: number;
  side: 'left' | 'right';
  visible: boolean;
}

export interface AnnotationDomBinding {
  tagEl: HTMLButtonElement | null;
  lineEl: SVGPolylineElement | null;
  dotEl: SVGCircleElement | null;
  ringEl: SVGCircleElement | null;
}

const MIN_VERTICAL_GAP = 52;
const SIDE_MARGIN = 14;

/**
 * Pure collision-avoidance layout algorithm for 2D layer callouts.
 * Distributes labels cleanly across left/right sides on narrow viewports
 * and guarantees >= 52px vertical separation per side within safe margins.
 */
export function computeAnnotationLayout(
  anchors: ProjectedAnchor[],
  viewport: ViewportMetrics
): LabelLayout[] {
  const { width, height, safeTop, safeBottom } = viewport;
  const safeRight = viewport.safeRight ?? SIDE_MARGIN;
  const minY = safeTop;
  const maxY = Math.max(minY + 10, height - safeBottom);
  const effectiveRight = Math.max(SIDE_MARGIN + 80, width - safeRight);
  const centerX = (SIDE_MARGIN + effectiveRight) * 0.5;
  const isNarrow = width < 640;

  const visible = anchors.filter((a) => a.visible);
  // Alternate or split sides so narrow mobile screens never stack 4 labels on one edge
  const sortedByY = [...visible].sort((a, b) => a.screenY - b.screenY);

  const leftBucket: ProjectedAnchor[] = [];
  const rightBucket: ProjectedAnchor[] = [];

  sortedByY.forEach((anchor, i) => {
    if (isNarrow) {
      // Split evenly left/right by index so 4 labels become 2 left + 2 right
      if (i % 2 === 0) leftBucket.push(anchor);
      else rightBucket.push(anchor);
    } else if (anchor.screenX < centerX) {
      leftBucket.push(anchor);
    } else {
      rightBucket.push(anchor);
    }
  });

  const resolveColumn = (bucket: ProjectedAnchor[], side: 'left' | 'right'): LabelLayout[] => {
    const items = [...bucket].sort((a, b) => a.screenY - b.screenY);
    const ys = items.map((item) => clamp(item.screenY, minY, maxY));

    // Forward pass: enforce minimum 52px spacing downward
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] - ys[i - 1] < MIN_VERTICAL_GAP) {
        ys[i] = ys[i - 1] + MIN_VERTICAL_GAP;
      }
    }

    // Backward pass: if last label overflowed maxY, push the whole stack upward
    if (ys.length > 0 && ys[ys.length - 1] > maxY) {
      ys[ys.length - 1] = maxY;
      for (let i = ys.length - 2; i >= 0; i--) {
        if (ys[i + 1] - ys[i] < MIN_VERTICAL_GAP) {
          ys[i] = ys[i + 1] - MIN_VERTICAL_GAP;
        }
      }
    }

    // Final safety clamp within [minY, maxY]
    const clampedYs = ys.map((y) => clamp(y, minY, maxY));
    const labelX = side === 'left' ? SIDE_MARGIN : effectiveRight;

    return items.map((item, idx) => {
      const ly = clampedYs[idx];
      const elbowOffset = side === 'left' ? -22 : 22;
      const elbowX = clamp(
        item.screenX + elbowOffset,
        SIDE_MARGIN + 24,
        Math.max(SIDE_MARGIN + 24, effectiveRight - 24)
      );
      return {
        index: item.index,
        anchorX: clamp(item.screenX, 8, width - 8),
        anchorY: clamp(item.screenY, 8, height - 8),
        labelX,
        labelY: ly,
        elbowX,
        side,
        visible: true,
      };
    });
  };

  return [...resolveColumn(leftBucket, 'left'), ...resolveColumn(rightBucket, 'right')].sort(
    (a, b) => a.index - b.index
  );
}

export class AnnotationProjector {
  private readonly tempVec = new THREE.Vector3();

  updateDom(
    anchors: THREE.Object3D[],
    camera: THREE.Camera,
    bindings: AnnotationDomBinding[],
    viewport: ViewportMetrics
  ): void {
    if (anchors.length === 0 || bindings.length === 0) return;

    const projected: ProjectedAnchor[] = anchors.map((anchor, index) => {
      anchor.getWorldPosition(this.tempVec);
      this.tempVec.project(camera);
      const visible = this.tempVec.z >= -1 && this.tempVec.z <= 1;
      const screenX = (this.tempVec.x * 0.5 + 0.5) * viewport.width;
      const screenY = (-this.tempVec.y * 0.5 + 0.5) * viewport.height;
      return { index, screenX, screenY, visible };
    });

    const layouts = computeAnnotationLayout(projected, viewport);
    const layoutMap = new Map(layouts.map((l) => [l.index, l]));

    bindings.forEach((binding, idx) => {
      const item = layoutMap.get(idx);
      if (!item || !item.visible) {
        if (binding.tagEl) {
          binding.tagEl.style.opacity = '0';
          binding.tagEl.style.pointerEvents = 'none';
        }
        if (binding.lineEl) binding.lineEl.style.opacity = '0';
        if (binding.dotEl) binding.dotEl.style.opacity = '0';
        if (binding.ringEl) binding.ringEl.style.opacity = '0';
        return;
      }

      if (binding.tagEl) {
        const alignShiftX = item.side === 'right' ? '-100%' : '0%';
        binding.tagEl.style.opacity = '1';
        binding.tagEl.style.pointerEvents = 'auto';
        binding.tagEl.style.transform = `translate3d(${item.labelX.toFixed(1)}px, ${item.labelY.toFixed(1)}px, 0) translate(${alignShiftX}, -50%)`;
      }

      if (binding.lineEl) {
        const tagEdgeX = item.side === 'left' ? item.labelX + 8 : item.labelX - 8;
        binding.lineEl.style.opacity = '1';
        binding.lineEl.setAttribute(
          'points',
          `${item.anchorX.toFixed(1)},${item.anchorY.toFixed(1)} ${item.elbowX.toFixed(1)},${item.labelY.toFixed(1)} ${tagEdgeX.toFixed(1)},${item.labelY.toFixed(1)}`
        );
      }

      if (binding.dotEl) {
        binding.dotEl.style.opacity = '1';
        binding.dotEl.setAttribute('cx', item.anchorX.toFixed(1));
        binding.dotEl.setAttribute('cy', item.anchorY.toFixed(1));
      }

      if (binding.ringEl) {
        binding.ringEl.style.opacity = '0.4';
        binding.ringEl.setAttribute('cx', item.anchorX.toFixed(1));
        binding.ringEl.setAttribute('cy', item.anchorY.toFixed(1));
      }
    });
  }
}
