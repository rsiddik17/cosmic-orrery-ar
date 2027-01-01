import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uInnerRadius;
  uniform float uOuterRadius;
  uniform float uOpacity;
  uniform float uIsSaturn;
  varying vec3 vLocalPos;

  void main() {
    float r = length(vLocalPos.xy);
    float t = clamp((r - uInnerRadius) / max(0.0001, (uOuterRadius - uInnerRadius)), 0.0, 1.0);

    // Smooth feathering at inner and outer boundaries
    float edgeFade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));

    // Fine concentric ring bands + Cassini division for Saturn
    float fineBands = 0.72 + 0.28 * sin(t * 95.0) * cos(t * 31.0);
    float cassini = uIsSaturn > 0.5
      ? 1.0 - 0.85 * smoothstep(0.56, 0.60, t) * (1.0 - smoothstep(0.64, 0.68, t))
      : 0.45;

    float density = edgeFade * fineBands * cassini;
    vec3 tint = mix(uColor * 0.75, uColor * 1.15, sin(t * 18.0) * 0.5 + 0.5);
    gl_FragColor = vec4(tint, clamp(density * 0.82 * uOpacity, 0.0, 0.92));
  }
`;

export function createPlanetRingsMaterial(
  hexColor: string,
  innerRadius: number,
  outerRadius: number,
  isSaturn: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
      uOpacity: { value: 1 },
      uIsSaturn: { value: isSaturn ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
