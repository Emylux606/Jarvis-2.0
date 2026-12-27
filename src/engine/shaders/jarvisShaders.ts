import * as THREE from 'three';

const NOISE_GLSL = `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.07 + vec3(0.13, 0.29, 0.41);
      a *= 0.5;
    }
    return v;
  }
`;

export function createPlasmaCoreMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.4 },
      uAudioBass: { value: 0 },
      uAudioMid: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(0x38d2ff) },
      uSecondaryColor: { value: new THREE.Color(0x0b4c72) },
      uAccentColor: { value: new THREE.Color(0xf5a64a) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uAudioBass;
      uniform float uAudioMid;

      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vObjPos;
      varying float vDisp;

      ${NOISE_GLSL}

      void main() {
        vObjPos = position;
        vec3 flowPos = position * 2.1 + vec3(uTime * 0.45, -uTime * 0.32, uTime * 0.24);
        float n = fbm(flowPos);
        float pulse = sin(uTime * 3.0 + length(position) * 4.0) * 0.015;
        float disp = (n - 0.45) * (0.11 * uIntensity + uAudioBass * 0.16 + uAudioMid * 0.08) + pulse * uIntensity;
        vDisp = n;

        vec3 displaced = position + normal * disp;
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uAudioBass;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform vec3 uAccentColor;

      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vObjPos;
      varying float vDisp;

      ${NOISE_GLSL}

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vNormalWorld), viewDir), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.4);

        vec3 q = vObjPos * 2.9 + vec3(0.0, uTime * 0.58, -uTime * 0.36);
        float swirl = fbm(q + vec3(vDisp * 2.4));
        float fine = fbm(q * 2.2 - vec3(uTime * 0.4, 0.0, uTime * 0.3));
        float filaments = smoothstep(0.38, 0.8, swirl);
        float arcs = smoothstep(0.62, 0.86, abs(fine - 0.5) * 2.0);

        vec3 deepTrench = uSecondaryColor * 0.28;
        vec3 coreCol = mix(deepTrench, uPrimaryColor * 1.1, filaments);
        vec3 hotRidge = mix(uPrimaryColor, vec3(0.95, 0.99, 1.0), 0.72);
        vec3 col = mix(coreCol, hotRidge, arcs * 0.65 + pow(ndotv, 3.4) * 0.48);
        col += uAccentColor * smoothstep(0.72, 0.92, swirl) * 0.38;
        col += uPrimaryColor * fresnel * (1.25 + uIntensity * 0.65);

        float luminance = (0.28 + uIntensity * 0.98) * (0.85 + uAudioBass * 0.42);
        gl_FragColor = vec4(col * luminance, 1.0);
      }
    `,
  });
}

export function createEnergyShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.3 },
      uColor: { value: new THREE.Color(0x38d2ff) },
      uAudioHigh: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      uniform float uAudioHigh;

      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = abs(dot(normalize(vNormalWorld), viewDir));
        float fresnel = pow(1.0 - ndotv, 2.8);

        float scan = smoothstep(0.92, 1.0, sin(vUv.y * 90.0 - uTime * 3.4) * 0.5 + 0.5);
        float wave = smoothstep(0.85, 1.0, sin(vUv.y * 12.0 - uTime * 1.4) * 0.5 + 0.5);
        float alpha = (fresnel * 0.72 + scan * 0.14 + wave * 0.16) * (0.14 + uIntensity * 0.45 + uAudioHigh * 0.25);

        gl_FragColor = vec4(uColor * (1.1 + wave * 0.45), clamp(alpha, 0.0, 0.85));
      }
    `,
  });
}

export function createVolumetricShaftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.3 },
      uColor: { value: new THREE.Color(0x38d2ff) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;

      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float edge = pow(abs(dot(normalize(vNormalWorld), viewDir)), 1.65);
        float verticalFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float shimmer = 0.82 + 0.18 * sin(vUv.x * 24.0 + uTime * 0.7) * sin(vUv.y * 10.0 - uTime * 0.9);
        float alpha = edge * verticalFade * shimmer * uIntensity * 0.11;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export function createConduitFlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 0.8 },
      uIntensity: { value: 0.4 },
      uColor: { value: new THREE.Color(0x38d2ff) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float flow = fract(vUv.x * 3.0 - uTime * uSpeed * 0.55);
        float pulse = smoothstep(0.0, 0.18, flow) * smoothstep(0.55, 0.18, flow);
        float baseLine = 0.18;
        float brightness = (baseLine + pulse * 1.4) * uIntensity;
        gl_FragColor = vec4(uColor * (1.0 + pulse * 0.7), clamp(brightness, 0.0, 0.95));
      }
    `,
  });
}

export function createHoloRingShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.4 },
      uColor: { value: new THREE.Color(0x38d2ff) },
      uAudioMid: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      uniform float uAudioMid;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float angle = atan(p.y, p.x);

        float ticks = step(0.84, fract((angle + 3.14159) / 6.28318 * 48.0));
        float outerArc = smoothstep(0.95, 0.93, r) * smoothstep(0.86, 0.88, r);
        float innerArc = smoothstep(0.76, 0.75, r) * smoothstep(0.72, 0.73, r);
        float sweep = smoothstep(0.4, 1.0, sin(angle * 2.0 - uTime * 1.8) * 0.5 + 0.5);
        float tickRing = smoothstep(0.84, 0.83, r) * smoothstep(0.77, 0.78, r) * ticks;

        float mask = outerArc * (0.28 + sweep * 0.55) + innerArc * (0.2 + 0.4 * (1.0 - sweep)) + tickRing * (0.35 + uAudioMid * 0.4);
        float alpha = mask * uIntensity * 0.65;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor * (1.0 + uAudioMid * 0.45), alpha);
      }
    `,
  });
}

export const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChromatic: { value: 0.0014 },
    uVignette: { value: 0.38 },
    uContrast: { value: 1.04 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uContrast;
    varying vec2 vUv;

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      vec2 offset = dir * uChromatic * dist;

      float r = texture2D(tDiffuse, vUv - offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + offset).b;
      vec3 col = vec3(r, g, b);

      // Filmic subtle S-curve contrast
      col = mix(col, col * col * (3.0 - 2.0 * col), uContrast - 1.0);

      // Tasteful edge vignette preserving central clarity
      float vig = smoothstep(0.95, 0.32, dist * (1.0 + uVignette * 0.5));
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
