import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;

  void main() {
    vec3 viewDir = normalize(vViewPosition);
    float ndotv = abs(dot(normalize(vNormal), viewDir));
    float fresnel = pow(1.0 - ndotv, 2.4);
    float ripple = 0.88 + 0.12 * sin(vLocalPos.x * 16.0 + uTime * 1.4) * cos(vLocalPos.y * 14.0 - uTime * 1.1);
    vec3 color = mix(uOuterColor, uInnerColor, ndotv);
    float alpha = clamp(fresnel * ripple * 0.85, 0.0, 1.0) * uOpacity;
    gl_FragColor = vec4(color, alpha);
  }
`;

export function createSunCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uInnerColor: { value: new THREE.Color('#FFF2C2') },
      uOuterColor: { value: new THREE.Color('#E59C3A') },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}
