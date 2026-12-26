// Soft shading where surfaces meet: under eaves, in corners, where objects touch the ground.
// Measures nearby depth at half resolution, then darkens the finished picture with the result.
import * as THREE from 'three'

const vertexShader = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const triangle = new THREE.BufferGeometry()
triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))

export class Occlusion {
  private depth = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  private shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  private eye = new THREE.Camera()
  private size = new THREE.Vector2()
  private mesh = new THREE.Mesh(triangle)
  private measure = new THREE.ShaderMaterial({
    vertexShader,
    depthTest: false,
    depthWrite: false,
    uniforms: { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uReach: { value: 1 }, uLimit: { value: 100 }, uSize: { value: new THREE.Vector2() } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tDepth;
      uniform mat4 uInv, uProj;
      uniform float uReach, uLimit;
      uniform vec2 uSize;
      vec3 at(vec2 uv) {
        vec4 p = uInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0);
        return p.xyz / p.w;
      }
      void main() {
        if (texture2D(tDepth, vUv).x > 0.99999) { gl_FragColor = vec4(1.0); return; }
        vec3 p = at(vUv);
        vec2 px = 1.0 / uSize;
        // The nearer neighbour on each side gives clean normals along edges.
        vec3 r = at(vUv + vec2(px.x, 0.0)) - p, l = p - at(vUv - vec2(px.x, 0.0));
        vec3 u = at(vUv + vec2(0.0, px.y)) - p, d = p - at(vUv - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
        float spin = fract((cell.x + cell.y * 4.0) * 0.618 + cell.y * 0.25) * 6.2832;
        float dark = 0.0;
        for (int i = 0; i < 16; i++) {
          float f = (float(i) + 0.5) / 16.0;
          float a = spin + float(i) * 2.39996;
          float z = 1.0 - f * 0.92;
          float s = sqrt(1.0 - z * z);
          vec3 dir = vec3(cos(a) * s, sin(a) * s, z);
          vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
          vec3 q = p + (t * dir.x + cross(n, t) * dir.y + n * dir.z) * uReach * mix(0.12, 1.0, fract(f * 7.0 + 0.3) * fract(f * 7.0 + 0.3)) + n * uReach * 0.02;
          vec4 c = uProj * vec4(q, 1.0);
          float seen = at(c.xy / c.w * 0.5 + 0.5).z;
          float gap = seen - q.z;
          dark += step(uReach * 0.015, gap) * smoothstep(1.0, 0.0, gap / (uReach * 1.6));
        }
        // Only the subject is shaded, not the ground running off to the horizon.
        float near = smoothstep(uLimit * 1.25, uLimit, -p.z);
        gl_FragColor = vec4(vec3(1.0 - near * dark / 16.0), 1.0);
      }`,
  })
  private apply = new THREE.ShaderMaterial({
    vertexShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    uniforms: { tShade: { value: null }, tDepth: { value: null }, uSize: { value: new THREE.Vector2() }, uStrength: { value: 1 }, uNear: { value: 1 }, uFar: { value: 260 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tShade, tDepth;
      uniform vec2 uSize;
      uniform float uStrength, uNear, uFar;
      float far(vec2 uv) { float z = texture2D(tDepth, uv).x; return uNear * uFar / (uFar - z * (uFar - uNear)); }
      void main() {
        float here = far(vUv), sum = 0.0, weight = 0.0001;
        for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
          vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) / uSize;
          float w = smoothstep(0.03, 0.0, abs(far(uv) - here) / here);
          sum += texture2D(tShade, uv).r * w;
          weight += w;
        }
        float v = clamp(sum / weight, 0.0, 1.0);
        v = mix(1.0, pow(v, 1.7), uStrength);
        // Creases stay slightly warm rather than going grey.
        gl_FragColor = vec4(pow(vec3(v), vec3(0.94, 1.0, 1.02)), 1.0);
      }`,
  })

  constructor() {
    this.mesh.frustumCulled = false
  }

  /** Call after the scene has been drawn to the screen. */
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, reach: number, limit: number, strength: number, hide: THREE.Object3D) {
    gl.getDrawingBufferSize(this.size)
    const w = Math.max(1, Math.round(this.size.x / 2))
    const h = Math.max(1, Math.round(this.size.y / 2))
    if (this.shade.width !== w || this.shade.height !== h) {
      this.depth.setSize(w, h)
      this.shade.setSize(w, h)
    }
    const { autoClear, shadowMap } = gl
    const live = shadowMap.autoUpdate
    shadowMap.autoUpdate = false
    hide.visible = false
    scene.overrideMaterial = this.plain
    gl.setRenderTarget(this.depth)
    gl.clear()
    gl.render(scene, camera)
    scene.overrideMaterial = null
    hide.visible = true
    shadowMap.autoUpdate = live

    const m = this.measure.uniforms
    m.tDepth!.value = this.depth.depthTexture
    m.uInv!.value.copy(camera.projectionMatrixInverse)
    m.uProj!.value.copy(camera.projectionMatrix)
    m.uReach!.value = reach
    m.uLimit!.value = limit
    m.uSize!.value.set(w, h)
    this.mesh.material = this.measure
    gl.setRenderTarget(this.shade)
    gl.render(this.mesh, this.eye)

    const a = this.apply.uniforms
    a.tShade!.value = this.shade.texture
    a.tDepth!.value = this.depth.depthTexture
    a.uSize!.value.set(w, h)
    a.uStrength!.value = strength
    a.uNear!.value = camera.near
    a.uFar!.value = camera.far
    this.mesh.material = this.apply
    gl.autoClear = false
    gl.setRenderTarget(null)
    gl.render(this.mesh, this.eye)
    gl.autoClear = autoClear
  }

  dispose() {
    this.depth.depthTexture?.dispose()
    for (const x of [this.depth, this.shade, this.plain, this.measure, this.apply]) x.dispose()
  }
}
