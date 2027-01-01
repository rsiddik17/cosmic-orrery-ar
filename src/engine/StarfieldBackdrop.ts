import * as THREE from 'three';

export const SHOOTING_STAR_COUNT = 3;
const BASE_STAR_SIZE = 0.28;

interface ShootingStarSlot {
  line: THREE.Line;
  progress: number;
  duration: number;
  start: THREE.Vector3;
  dir: THREE.Vector3;
}

/**
 * Shared deep-space Observatory starfield (720 glowing multi-color stars +
 * 3 staggered shooting stars every 3–5s) reusable in both 3D Preview (scale 1)
 * and MindAR pixel-space frustum [10..100000] (scale 800).
 */
export class StarfieldBackdrop {
  readonly group = new THREE.Group();
  readonly starMaterial: THREE.PointsMaterial;
  readonly starCount: number;

  private readonly stars: THREE.Points;
  private readonly starTexture: THREE.Texture | null;
  private readonly shootingStars: ShootingStarSlot[];
  private readonly tempHead = new THREE.Vector3();
  private readonly tempTail = new THREE.Vector3();
  private opacity = 1;

  constructor(starCount = 720) {
    this.starCount = starCount;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#F4F1EA'),
      new THREE.Color('#F4F1EA'),
      new THREE.Color('#E5B869'),
      new THREE.Color('#BFD7F2'),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 13 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const col = palette[i % palette.length];
      const brightness = 0.65 + Math.random() * 0.35;
      colors[i * 3] = col.r * brightness;
      colors[i * 3 + 1] = col.g * brightness;
      colors[i * 3 + 2] = col.b * brightness;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.starTexture = this.createStarSpriteTexture();
    this.starMaterial = new THREE.PointsMaterial({
      size: BASE_STAR_SIZE,
      map: this.starTexture ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.stars = new THREE.Points(starGeo, this.starMaterial);
    this.group.add(this.stars);

    const shootColors = [0xf4f1ea, 0xe5b869, 0xcbe4ff];
    this.shootingStars = Array.from({ length: SHOOTING_STAR_COUNT }, (_, idx) => {
      const shootGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-1.4, 0.35, 0),
      ]);
      const shootMat = new THREE.LineBasicMaterial({
        color: shootColors[idx % shootColors.length],
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(shootGeo, shootMat);
      this.group.add(line);
      return {
        line,
        progress: -(0.6 + idx * 0.78),
        duration: 1.05 + idx * 0.14,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(),
      };
    });
  }

  private createStarSpriteTexture(): THREE.Texture | null {
    if (typeof document === 'undefined') return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.28, 'rgba(244, 241, 234, 0.85)');
      grad.addColorStop(0.65, 'rgba(229, 184, 105, 0.22)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    } catch {
      return null;
    }
  }

  configureScale(scale: number): void {
    this.group.scale.setScalar(scale);
    // PointsMaterial.size is in world units (not scaled by parent group.scale),
    // so multiply proportionally to preserve identical screen star size in AR frustum
    this.starMaterial.size = BASE_STAR_SIZE * scale;
  }

  setOpacity(alpha: number): void {
    this.opacity = Math.max(0, Math.min(1, alpha));
    this.group.visible = this.opacity > 0.02;
  }

  update(dt: number, nowMs: number): void {
    if (!this.group.visible) return;

    this.stars.rotation.y += dt * 0.008;
    this.starMaterial.opacity = (0.78 + 0.14 * Math.sin(nowMs * 0.0014)) * this.opacity;

    for (const slot of this.shootingStars) {
      const mat = slot.line.material as THREE.LineBasicMaterial;
      slot.progress += dt;

      if (slot.progress < 0) {
        mat.opacity = 0;
        continue;
      }

      if (slot.progress <= dt * 1.5) {
        const side = Math.random() > 0.5 ? 1 : -1;
        slot.start.set(
          side * (5.5 + Math.random() * 6.5),
          2.2 + Math.random() * 5.2,
          -14 - Math.random() * 8
        );
        slot.dir.set(
          -side * (9.5 + Math.random() * 5.0),
          -(2.8 + Math.random() * 2.8),
          (Math.random() - 0.5) * 3.0
        );
        slot.duration = 0.95 + Math.random() * 0.4;
      }

      const t = slot.progress / slot.duration;
      if (t >= 1) {
        mat.opacity = 0;
        slot.progress = -(3.0 + Math.random() * 2.0);
        continue;
      }

      this.tempHead.copy(slot.start).addScaledVector(slot.dir, t);
      this.tempTail.copy(slot.start).addScaledVector(slot.dir, Math.max(0, t - 0.18));
      const pos = slot.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      pos.setXYZ(0, this.tempHead.x, this.tempHead.y, this.tempHead.z);
      pos.setXYZ(1, this.tempTail.x, this.tempTail.y, this.tempTail.z);
      pos.needsUpdate = true;
      mat.opacity = Math.sin(t * Math.PI) * 0.85 * this.opacity;
    }
  }

  dispose(): void {
    this.stars.geometry.dispose();
    this.starMaterial.dispose();
    if (this.starTexture) {
      this.starTexture.dispose();
    }
    for (const slot of this.shootingStars) {
      slot.line.geometry.dispose();
      (slot.line.material as THREE.Material).dispose();
    }
  }
}
