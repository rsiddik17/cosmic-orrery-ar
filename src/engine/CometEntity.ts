import * as THREE from 'three';

const TAIL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uTailColor;
  uniform float uOpacity;
  uniform float uPulse;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float along = clamp(vUv.y, 0.0, 1.0);
    // Soft tapered plume: bright near coma (y ~ 0.9), feathery fade to tip (y = 0)
    float taper = pow(along, 1.45) * (1.0 - smoothstep(0.92, 1.0, along));
    float wisp = 0.84 + 0.16 * sin(vUv.x * 18.84 + uTime * 2.2 - along * 8.0);
    vec3 color = mix(uTailColor, uCoreColor, pow(along, 0.85));
    float alpha = taper * wisp * (0.64 + uPulse * 0.34) * uOpacity;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.96));
  }
`;

/**
 * Realistic periodic comet (1P/Halley) that glides across the OUTER background
 * sky (never piercing the planetary orbits), fades out cleanly, rests briefly,
 * and re-enters from a freshly randomized azimuth & elevation.
 */
export class CometEntity {
  readonly group = new THREE.Group();
  readonly hitMesh: THREE.Mesh;
  readonly hasDualTails = true;

  private readonly rng: () => number;
  private readonly nucleusMat: THREE.MeshStandardMaterial;
  private readonly innerComaMat: THREE.MeshBasicMaterial;
  private readonly outerComaMat: THREE.MeshBasicMaterial;
  private readonly ionTailMat: THREE.ShaderMaterial;
  private readonly dustTailMat: THREE.ShaderMaterial;
  private readonly ionTailMesh: THREE.Mesh;
  private readonly dustTailMesh: THREE.Mesh;
  private readonly sparkMat: THREE.PointsMaterial;
  private readonly nucleusMesh: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly startPos = new THREE.Vector3();
  private readonly endPos = new THREE.Vector3();
  private readonly controlPos = new THREE.Vector3();
  private readonly prevPos = new THREE.Vector3();
  private readonly velDir = new THREE.Vector3();
  private readonly antiSolarDir = new THREE.Vector3();
  private readonly dustDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly quat = new THREE.Quaternion();

  private elapsed = 0;
  private passProgress = 0;
  private passDuration = 12.0;
  private cooldownRemaining = 0;
  private pulseTimer = 0;
  private externalAlpha = 1;
  private passFadeAlpha = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;

    // 1. Irregular icy-rocky nucleus (displaced icosahedron for realistic craggy shape)
    const nucGeo = new THREE.IcosahedronGeometry(0.028, 1);
    const posAttr = nucGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const jitter = 0.84 + 0.32 * Math.abs(Math.sin(vx * 71 + vy * 53 + vz * 37));
      posAttr.setXYZ(i, vx * jitter, vy * jitter * 0.86, vz * jitter);
    }
    nucGeo.computeVertexNormals();
    this.nucleusMat = new THREE.MeshStandardMaterial({
      color: 0xdcebf5,
      emissive: new THREE.Color('#CBE8FF'),
      emissiveIntensity: 0.65,
      roughness: 0.82,
      transparent: true,
      opacity: 1,
    });
    this.geometries.push(nucGeo);
    this.materials.push(this.nucleusMat);
    this.nucleusMesh = new THREE.Mesh(nucGeo, this.nucleusMat);

    // 2. Dual-layer luminous coma halo (bright white-blue core + soft cyan outer halo)
    const innerComaGeo = new THREE.SphereGeometry(0.052, 18, 14);
    this.innerComaMat = new THREE.MeshBasicMaterial({
      color: 0xeaf6ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerComaGeo = new THREE.SphereGeometry(0.092, 18, 14);
    this.outerComaMat = new THREE.MeshBasicMaterial({
      color: 0x8cc9f5,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.geometries.push(innerComaGeo, outerComaGeo);
    this.materials.push(this.innerComaMat, this.outerComaMat);

    // 3. Slender electric ice-blue Ion Tail (points strictly away from the Sun)
    const ionLen = 0.86;
    const ionGeo = new THREE.ConeGeometry(0.036, ionLen, 20, 1, true);
    ionGeo.rotateX(Math.PI);
    ionGeo.translate(0, ionLen * 0.5, 0);
    this.ionTailMat = new THREE.ShaderMaterial({
      vertexShader: TAIL_VERTEX,
      fragmentShader: TAIL_FRAGMENT,
      uniforms: {
        uCoreColor: { value: new THREE.Color('#E8F7FF') },
        uTailColor: { value: new THREE.Color('#5CA9E6') },
        uOpacity: { value: 1 },
        uPulse: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.geometries.push(ionGeo);
    this.materials.push(this.ionTailMat);
    this.ionTailMesh = new THREE.Mesh(ionGeo, this.ionTailMat);

    // 4. Wider warm ivory-brass Dust Tail (angled gracefully between anti-solar & flight trail)
    const dustLen = 0.68;
    const dustGeo = new THREE.ConeGeometry(0.072, dustLen, 20, 1, true);
    dustGeo.rotateX(Math.PI);
    dustGeo.translate(0, dustLen * 0.5, 0);
    this.dustTailMat = new THREE.ShaderMaterial({
      vertexShader: TAIL_VERTEX,
      fragmentShader: TAIL_FRAGMENT,
      uniforms: {
        uCoreColor: { value: new THREE.Color('#F4F1EA') },
        uTailColor: { value: new THREE.Color('#E5B869') },
        uOpacity: { value: 0.85 },
        uPulse: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.geometries.push(dustGeo);
    this.materials.push(this.dustTailMat);
    this.dustTailMesh = new THREE.Mesh(dustGeo, this.dustTailMat);

    // 5. Shimmering stardust particles suspended along the dust tail
    const sparkCount = 28;
    const sparkPos = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      const along = 0.06 + (i / sparkCount) * (dustLen * 0.88);
      const spread = (along / dustLen) * 0.055;
      const a = i * 2.39996;
      sparkPos[i * 3] = Math.cos(a) * spread;
      sparkPos[i * 3 + 1] = along;
      sparkPos[i * 3 + 2] = Math.sin(a) * spread;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    this.sparkMat = new THREE.PointsMaterial({
      color: 0xf4f1ea,
      size: 0.022,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.geometries.push(sparkGeo);
    this.materials.push(this.sparkMat);
    const sparks = new THREE.Points(sparkGeo, this.sparkMat);
    this.dustTailMesh.add(sparks);

    // 6. Generous invisible hit sphere for comfortable tapping on phones
    const hitGeo = new THREE.SphereGeometry(0.2, 12, 10);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.geometries.push(hitGeo);
    this.materials.push(hitMat);
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitMesh.userData.discoveryId = 'halley-comet';

    this.group.add(
      this.nucleusMesh,
      new THREE.Mesh(innerComaGeo, this.innerComaMat),
      new THREE.Mesh(outerComaGeo, this.outerComaMat),
      this.ionTailMesh,
      this.dustTailMesh,
      this.hitMesh
    );

    this.spawnRandomTrajectory();
    this.applyPositionAt(0.08);
  }

  private spawnRandomTrajectory(): void {
    // Pick a random outer-sky tangent arc completely OUTSIDE Pluto's orbit (radius 1.44):
    // closest approach radius sits at 1.95..2.55 with elevation +/- 0.45..0.95
    const azimuth = this.rng() * Math.PI * 2;
    const sweepDir = this.rng() > 0.5 ? 1 : -1;
    const closestRadius = 1.95 + this.rng() * 0.6;
    const elevationSign = this.rng() > 0.5 ? 1 : -1;
    const midY = elevationSign * (0.45 + this.rng() * 0.5);

    const radialX = Math.cos(azimuth);
    const radialZ = Math.sin(azimuth);
    const tangentX = -radialZ * sweepDir;
    const tangentZ = radialX * sweepDir;
    const halfSpan = 2.6 + this.rng() * 0.7;
    const ySlope = (this.rng() - 0.5) * 0.9;

    this.controlPos.set(radialX * closestRadius, midY, radialZ * closestRadius);
    this.startPos.set(
      radialX * (closestRadius + 0.75) - tangentX * halfSpan,
      midY - ySlope,
      radialZ * (closestRadius + 0.75) - tangentZ * halfSpan
    );
    this.endPos.set(
      radialX * (closestRadius + 0.75) + tangentX * halfSpan,
      midY + ySlope,
      radialZ * (closestRadius + 0.75) + tangentZ * halfSpan
    );

    this.passDuration = 10.5 + this.rng() * 3.5;
    this.passProgress = 0;
  }

  private applyPositionAt(t: number): void {
    const inv = 1 - t;
    this.prevPos.copy(this.group.position);

    // Smooth quadratic Bezier arc gliding gracefully through the outer sky
    const x = inv * inv * this.startPos.x + 2 * inv * t * this.controlPos.x + t * t * this.endPos.x;
    const y = inv * inv * this.startPos.y + 2 * inv * t * this.controlPos.y + t * t * this.endPos.y;
    const z = inv * inv * this.startPos.z + 2 * inv * t * this.controlPos.z + t * t * this.endPos.z;
    this.group.position.set(x, y, z);

    // Fade in smoothly at entry (0..0.14) and fade out cleanly at exit (0.84..1.0)
    const fadeIn = Math.min(1, t / 0.14);
    const fadeOut = Math.min(1, (1 - t) / 0.16);
    this.passFadeAlpha = Math.max(0, Math.min(fadeIn, fadeOut));

    // Ion tail points strictly away from the Sun
    this.antiSolarDir.copy(this.group.position).normalize();
    this.quat.setFromUnitVectors(this.upVec, this.antiSolarDir);
    this.ionTailMesh.quaternion.copy(this.quat);

    // Dust tail blends anti-solar direction with trailing flight vector for natural curvature
    this.velDir.subVectors(this.prevPos, this.group.position);
    if (this.velDir.lengthSq() > 1e-8) {
      this.velDir.normalize();
      this.dustDir.copy(this.antiSolarDir).multiplyScalar(0.62).addScaledVector(this.velDir, 0.38).normalize();
    } else {
      this.dustDir.copy(this.antiSolarDir);
    }
    this.quat.setFromUnitVectors(this.upVec, this.dustDir);
    this.dustTailMesh.quaternion.copy(this.quat);
  }

  update(dt: number, orbitMultiplier = 1): void {
    this.elapsed += dt;
    this.ionTailMat.uniforms.uTime.value = this.elapsed;
    this.dustTailMat.uniforms.uTime.value = this.elapsed;
    this.nucleusMesh.rotation.y += dt * 0.9;
    this.nucleusMesh.rotation.x += dt * 0.45;

    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt);
      this.passFadeAlpha = 0;
      this.group.visible = false;
      this.hitMesh.visible = false;
      if (this.cooldownRemaining === 0) {
        this.spawnRandomTrajectory();
        this.applyPositionAt(0);
      }
      this.syncOpacities();
      return;
    }

    const speedFactor = orbitMultiplier === 0 ? 0.35 : Math.max(0.5, Math.min(1.6, orbitMultiplier));
    this.passProgress += (dt / this.passDuration) * speedFactor;

    if (this.passProgress >= 1) {
      // Disappear cleanly for 2.5 - 4.5 seconds before appearing from a new random direction
      this.cooldownRemaining = 2.5 + this.rng() * 2.0;
      this.passFadeAlpha = 0;
      this.group.visible = false;
      this.hitMesh.visible = false;
    } else {
      this.applyPositionAt(this.passProgress);
      const visibleNow = this.passFadeAlpha * this.externalAlpha > 0.03;
      this.group.visible = visibleNow;
      this.hitMesh.visible = visibleNow;
    }

    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      const pulse = Math.sin((1 - this.pulseTimer / 1.1) * Math.PI);
      this.ionTailMat.uniforms.uPulse.value = pulse;
      this.dustTailMat.uniforms.uPulse.value = pulse;
    } else {
      this.ionTailMat.uniforms.uPulse.value = 0;
      this.dustTailMat.uniforms.uPulse.value = 0;
    }

    this.syncOpacities();
  }

  private syncOpacities(): void {
    const a = this.passFadeAlpha * this.externalAlpha;
    this.nucleusMat.opacity = a;
    this.innerComaMat.opacity = 0.55 * a;
    this.outerComaMat.opacity = 0.24 * a;
    this.ionTailMat.uniforms.uOpacity.value = a;
    this.dustTailMat.uniforms.uOpacity.value = 0.85 * a;
    this.sparkMat.opacity = 0.65 * a;
  }

  triggerPulse(): void {
    this.pulseTimer = 1.1;
  }

  setOpacity(opacity: number): void {
    this.externalAlpha = opacity;
    this.syncOpacities();
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
