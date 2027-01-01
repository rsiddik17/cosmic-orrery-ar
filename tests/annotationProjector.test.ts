import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  AnnotationProjector,
  computeAnnotationLayout,
  type ProjectedAnchor,
} from '../src/engine/AnnotationProjector';

describe('AnnotationProjector collision avoidance', () => {
  it('separates clustered labels vertically by at least 52px and clamps within safe mobile viewport', () => {
    const anchors: ProjectedAnchor[] = [
      { index: 0, screenX: 195, screenY: 310, visible: true },
      { index: 1, screenX: 205, screenY: 314, visible: true },
      { index: 2, screenX: 215, screenY: 318, visible: true },
      { index: 3, screenX: 225, screenY: 320, visible: true },
    ];

    const layout = computeAnnotationLayout(anchors, {
      width: 360,
      height: 640,
      safeTop: 72,
      safeBottom: 150,
    });

    expect(layout).toHaveLength(4);
    const bySide = {
      left: layout.filter((l) => l.side === 'left').sort((a, b) => a.labelY - b.labelY),
      right: layout.filter((l) => l.side === 'right').sort((a, b) => a.labelY - b.labelY),
    };

    for (const sideList of [bySide.left, bySide.right]) {
      for (let i = 1; i < sideList.length; i++) {
        expect(sideList[i].labelY - sideList[i - 1].labelY).toBeGreaterThanOrEqual(52);
      }
    }

    for (const item of layout) {
      expect(item.labelY).toBeGreaterThanOrEqual(72);
      expect(item.labelY).toBeLessThanOrEqual(640 - 150);
      expect(item.labelX).toBeGreaterThanOrEqual(12);
      expect(item.labelX).toBeLessThanOrEqual(360 - 12);
    }
  });

  it('respects desktop safeRight margin so right-side labels never hide behind FocusTelemetryCard', () => {
    const anchors: ProjectedAnchor[] = [
      { index: 0, screenX: 600, screenY: 360, visible: true },
      { index: 1, screenX: 650, screenY: 400, visible: true },
    ];

    const layout = computeAnnotationLayout(anchors, {
      width: 1280,
      height: 720,
      safeTop: 76,
      safeBottom: 130,
      safeRight: 344,
    });

    for (const item of layout.filter((l) => l.side === 'right')) {
      expect(item.labelX).toBeLessThanOrEqual(1280 - 344);
    }
  });

  it('disables pointerEvents on hidden annotation tags so invisible labels cannot block taps', () => {
    const projector = new AnnotationProjector();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 5);
    camera.updateMatrixWorld(true);

    // Anchor placed behind camera -> projected z > 1 (hidden)
    const behindAnchor = new THREE.Object3D();
    behindAnchor.position.set(0, 0, 10);
    behindAnchor.updateMatrixWorld(true);

    const tagEl = document.createElement('button');
    tagEl.style.pointerEvents = 'auto';

    projector.updateDom(
      [behindAnchor],
      camera,
      [{ tagEl, lineEl: null, dotEl: null, ringEl: null }],
      { width: 360, height: 640, safeTop: 72, safeBottom: 150 }
    );

    expect(tagEl.style.opacity).toBe('0');
    expect(tagEl.style.pointerEvents).toBe('none');
  });
});

