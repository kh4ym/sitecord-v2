// The backdrop: a soft mesh gradient with slow folds like draped silk. A dot grid lies on the
// cloth and bends with it, fading out where text sits. Fine grain hides colour banding.
import * as THREE from 'three'

export const silk = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
  uniforms: {
    uTime: { value: 0 },
    uSize: { value: new THREE.Vector2(1, 1) },
    uRatio: { value: 1 },
    uDark: { value: 0 },
    uStacked: { value: 0 },
    uFlip: { value: 0 },
    uShift: { value: 0 },
    uGrain: { value: 0 },
  },
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform float uTime, uRatio, uDark, uStacked, uFlip, uShift, uGrain;
    uniform vec2 uSize;

    float cloth(vec2 p) {
      float t = uTime * 0.045;
      p += 0.42 * vec2(sin(p.y * 1.25 + t * 1.7), cos(p.x * 0.95 - t * 1.3));
      p += 0.16 * vec2(sin(p.y * 2.7 - t * 2.1 + 1.3), sin(p.x * 2.3 + t));
      float broad = sin(dot(p, vec2(1.5, 2.15)) + t * 2.0);
      float fold = sin(dot(p, vec2(3.3, 4.1)) + 1.7 * sin(p.x * 1.4 - t) + t * 1.4);
      float pleat = sin(dot(p, vec2(5.8, 9.4)) + 2.2 * sin(p.y * 1.1 + t) - t);
      return 0.55 * broad + 0.30 * fold * fold * sign(fold) + 0.10 * pleat;
    }
    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    void main() {
      vec2 px = gl_FragCoord.xy / uRatio;
      vec2 uv = gl_FragCoord.xy / (uSize * uRatio);
      vec2 p = (px - 0.5 * uSize) / 760.0 + vec2(uShift * 0.22, uShift * 0.09);

      float e = 0.012;
      float h = cloth(p);
      vec2 slope = vec2(cloth(p + vec2(e, 0.0)) - h, cloth(p + vec2(0.0, e)) - h) / e;
      vec3 n = normalize(vec3(-slope * 0.36, 1.0));
      vec3 l = normalize(vec3(-0.45, 0.62, 0.64));
      float lit = dot(n, l);
      float sheen = pow(max(dot(n, normalize(l + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
      float shade = smoothstep(0.15, 1.0, lit);

      // Three soft pools of colour drifting under the cloth.
      float t = uTime * 0.03;
      float a = smoothstep(1.25, 0.0, distance(p, vec2(0.75 + 0.2 * sin(t), 0.25 + 0.15 * cos(t * 1.3))));
      float b = smoothstep(1.35, 0.0, distance(p, vec2(-0.85 + 0.15 * cos(t * 0.8), -0.35)));
      float c = smoothstep(0.9, 0.0, distance(p, vec2(0.25, -0.7 + 0.1 * sin(t * 1.1))));

      vec3 light = vec3(0.957, 0.949, 0.933);
      light = mix(light, vec3(0.80, 0.845, 1.0), a * 0.85);
      light = mix(light, vec3(0.985, 0.965, 0.93), b * 0.7);
      light = mix(light, vec3(0.70, 0.765, 1.0), c * 0.42);
      light *= mix(0.885, 1.015, shade);
      light += sheen * 0.05;

      vec3 dark = vec3(0.036, 0.039, 0.058);
      dark = mix(dark, vec3(0.062, 0.115, 0.42), a * 0.62);
      dark = mix(dark, vec3(0.055, 0.060, 0.10), b * 0.6);
      dark = mix(dark, vec3(0.085, 0.17, 0.62), c * 0.32);
      dark *= mix(0.5, 1.28, shade);
      dark += sheen * vec3(0.05, 0.07, 0.16);

      float quiet = mix(smoothstep(0.56, 0.24, mix(uv.x, 1.0 - uv.x, uFlip)), smoothstep(0.62, 0.40, uv.y), uStacked);
      vec3 col = mix(light, dark, uDark);
      vec3 flat_ = mix(vec3(0.945, 0.943, 0.945), vec3(0.042, 0.047, 0.078), uDark);
      col = mix(col, flat_, quiet * 0.42);

      vec2 grid = (px + slope * 4.2 + vec2(uShift * 40.0, 0.0)) / 22.0;
      float d = length(fract(grid) - 0.5) * 22.0;
      float dots = 1.0 - smoothstep(0.75, 1.55, d);
      float edge = smoothstep(0.0, 0.16, uv.y) * smoothstep(0.0, 0.16, 1.0 - uv.y);
      float ink = dots * (1.0 - quiet * 0.94) * edge * mix(0.35, 1.0, shade);
      col = mix(col, mix(vec3(0.14, 0.28, 0.96), vec3(0.62, 0.70, 1.0), uDark), ink * mix(0.34, 0.36, uDark));

      col += (hash(gl_FragCoord.xy + uGrain * 91.7) - 0.5) * mix(0.030, 0.036, uDark);
      gl_FragColor = vec4(col, 1.0);
    }`,
})
export const silkPlane = new THREE.BufferGeometry()
silkPlane.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
