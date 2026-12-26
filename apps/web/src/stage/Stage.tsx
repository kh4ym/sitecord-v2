// The director: owns the backdrop, the lights and the camera, and flies between scenes.
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { getLang, subscribeLang } from '../lib/lang.ts'
import { hadIntro, introPlaying, sceneReady } from '../lib/intro.ts'
import { getTheme, subscribeTheme } from '../lib/theme.ts'
import { House } from './House.tsx'
import { damp, live, slowDown } from './live.ts'
import { Hats, Materials, Phone } from './Props.tsx'
import { silk, silkPlane } from './silk.ts'
import { SCENES, getStage, subscribeStage, useStage } from './store.ts'

type Place = 'house' | 'materials' | 'phone' | 'hats'
const PLACES: Record<Place, [number, number]> = { house: [0, 0], materials: [54, 0], phone: [54, -54], hats: [0, -54] }

interface Shot {
  place: Place
  turn: number
  rise: number
  radius: () => number
  look: () => number
}
const houseLook = () => live.height.house * 0.36
const SHOTS: Shot[] = [
  { place: 'house', turn: -0.62, rise: 0.24, radius: () => live.radius.house * 0.98, look: houseLook },
  { place: 'house', turn: 0.66, rise: 0.4, radius: () => live.radius.house * 1.1, look: () => live.height.house * 0.36 + 2.1 * (getStage().lifted ? 1 : 0) },
  { place: 'materials', turn: 0.16, rise: 0.3, radius: () => 6.1, look: () => 1.3 },
  { place: 'phone', turn: -0.5, rise: 0.05, radius: () => 4.9, look: () => 5.1 },
  { place: 'hats', turn: 0.34, rise: 0.27, radius: () => 2.5 + 1.08 * Math.min(5, getStage().hats.length), look: () => 0.9 },
  { place: 'house', turn: -0.34, rise: 0.09, radius: () => live.radius.house * 0.94, look: houseLook },
]
const FOV = 26
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const mix = THREE.MathUtils.lerp

/** A photographer's studio: big soft panels, used only for reflections and fill light. */
function studio(gl: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#8f949f')
  const panel = (color: string, power: number, size: [number, number], at: [number, number, number]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    mesh.position.set(...at)
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  panel('#ffffff', 5, [9, 9], [0, 9, 0])
  panel('#fff3e2', 7, [4, 9], [-9, 3, 4])
  panel('#dfe6ff', 4, [3, 10], [9, 2, -2])
  panel('#ffffff', 3, [10, 1.4], [0, 2.5, 10])
  panel('#4c5162', 1, [24, 24], [0, -7, 0])
  const pmrem = new THREE.PMREMGenerator(gl)
  const texture = pmrem.fromScene(scene, 0.035).texture
  pmrem.dispose()
  return texture
}

const touch = matchMedia('(pointer: coarse)').matches

export default function Stage() {
  return (
    <Canvas
      aria-hidden
      shadows={{ type: THREE.VSMShadowMap }}
      dpr={[1, touch ? 1.5 : 1.75]}
      frameloop={live.still ? 'demand' : 'always'}
      camera={{ fov: FOV, near: 1, far: 260 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
    >
      <Director />
      <At place="house"><House /></At>
      <At place="materials"><Materials /></At>
      <At place="phone"><Phone /></At>
      <At place="hats"><Hats /></At>
    </Canvas>
  )
}

/** Holds one set of objects in its place, and only draws it when the camera is near. */
function At({ place, children }: { place: Place; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const shown = useRef(place === SHOTS[Math.round(getStage().at)]!.place ? 1 : 0)
  useFrame((_, dt) => {
    const { at } = getStage()
    const near = SHOTS[Math.floor(at)]!.place === place || SHOTS[Math.ceil(at)]!.place === place
    const was = shown.current
    const s = (shown.current = damp(was, near ? 1 : 0, near ? 3 : 2, dt))
    if (Math.abs(s - was) > 0.0002 || s > 0.02 !== ref.current!.visible) live.moved = true
    ref.current!.visible = s > 0.02
    ref.current!.scale.setScalar(0.82 + 0.18 * s)
    ref.current!.position.y = (place === 'house' ? 0.5 : 0) - (1 - s) * 2
  })
  const [x, z] = PLACES[place]
  return (
    <group ref={ref} position={[x, 0, z]}>
      {children}
    </group>
  )
}

function Director() {
  const { gl, scene, camera, size, invalidate, setDpr, setFrameloop } = useThree()
  const key = useRef<THREE.DirectionalLight>(null)
  const rim = useRef<THREE.DirectionalLight>(null)
  const floor = useRef<THREE.ShadowMaterial>(null)
  const env = useMemo(() => studio(gl), [gl])
  const hand = useRef({ turn: 0, spin: 0, down: false, x: 0, px: 0, py: 0, sx: 0, sy: 0 })
  const cam = useRef<{ x: number; y: number; z: number; turn: number; rise: number; dist: number; radius: number; cx: number; cy: number } | null>(null)
  const pace = useRef({ gaps: [] as number[], time: 0, slow: 0, dpr: Math.min(devicePixelRatio, touch ? 1.5 : 1.75) })
  useStage((s) => s.at) // redraw on demand when motion is reduced

  useEffect(() => {
    scene.environment = env
    live.dark = getTheme() === 'dark' ? 1 : 0
    const wake = () => invalidate()
    const off = [subscribeStage(wake), subscribeTheme(wake), subscribeLang(wake)]
    return () => off.forEach((f) => f())
  }, [scene, env, invalidate])

  // Dragging anywhere that isn't text or a control turns the scene. Vertical swipes still scroll.
  useEffect(() => {
    const h = hand.current
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest?.('a,button,input,label,dialog,.glass,[data-solid]')) return
      Object.assign(h, { down: true, x: e.clientX, spin: 0 })
    }
    const move = (e: PointerEvent) => {
      h.px = e.clientX / innerWidth - 0.5
      h.py = e.clientY / innerHeight - 0.5
      if (!h.down) return
      h.spin = (e.clientX - h.x) * 0.0055
      h.turn -= h.spin
      h.x = e.clientX
      invalidate()
    }
    const up = () => (h.down = false)
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [invalidate])

  const drawn = useRef(false)
  const lit = useRef({ from: new THREE.Vector3(), at: new THREE.Vector3(), r: 0 })
  const last = useRef(getStage().at)
  const entrance = useRef({ t: hadIntro ? -0.25 : 1 }) // below 0 is a pause before it starts
  useFrame(({ clock }, dt) => {
    const { at } = getStage()
    const h = hand.current
    const time = live.still ? 12 : clock.elapsedTime
    live.dark = damp(live.dark, getTheme() === 'dark' ? 1 : 0, 3, dt)

    // Watch how long a typical frame takes. One long gap is a hidden tab or a page loading, not a slow device.
    const p = pace.current
    if (!live.still && drawn.current) {
      p.gaps.push(dt)
      p.time += dt
      if (p.time > 0.6 && p.gaps.length > 3) {
        const typical = p.gaps.sort((x, y) => x - y)[p.gaps.length >> 1]!
        p.slow = typical > 1 / 24 ? p.slow + 1 : 0
        if (typical > 1 / 8) slowDown('picture')
        else if (p.slow > 1) {
          // Still slow at the lowest resolution: stop the motion.
          slowDown('still')
          setFrameloop('demand')
        } else if (typical > 1 / 42 && p.dpr > 0.85) setDpr((p.dpr = p.slow ? 0.85 : Math.max(0.85, p.dpr * 0.8)))
        p.gaps = []
        p.time = 0
      }
    }

    const i = Math.min(SHOTS.length - 1, Math.floor(at))
    const a = SHOTS[i]!
    const b = SHOTS[Math.min(SHOTS.length - 1, i + 1)]!
    const t = smooth(at - i)
    live.openness = Math.max(0, 1 - Math.abs(at - SCENES.indexOf('open')) * 1.25)

    // Text sits left and the object right, or the other way round in Urdu; on narrow screens the object goes on top.
    const stacked = size.width < 1024
    const [cx, cy, regionW, regionH] = stacked ? [0.5, 0.262, 0.92, 0.35] : getLang() === 'ur' ? [0.232, 0.54, 0.45, 0.86] : [0.745, 0.54, 0.5, 0.86]
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const reach = Math.min(half * regionH, half * regionW * (size.width / size.height))
    const [ax, az] = PLACES[a.place]
    const [bx, bz] = PLACES[b.place]
    const radius = mix(a.radius(), b.radius(), t)
    const journey = a.place === b.place ? 0.12 : 0.5
    const target = {
      x: mix(ax, bx, t),
      z: mix(az, bz, t),
      y: mix(a.look() + (a.place === 'house' ? 0.5 : 0), b.look() + (b.place === 'house' ? 0.5 : 0), t),
      turn: mix(a.turn, b.turn, t) * (getLang() === 'ur' ? -1 : 1),
      rise: mix(a.rise, b.rise, t) + Math.sin(Math.PI * t) * 0.08,
      dist: (radius / Math.sin(Math.atan(reach))) * (1 + journey * Math.sin(Math.PI * t)),
      radius,
      cx,
      cy,
    }
    if (Math.abs(at - last.current) > 0.002) h.turn = damp(h.turn, 0, 2.5, dt)
    last.current = at
    if (!h.down) {
      h.turn -= h.spin
      h.spin = damp(h.spin, 0, 4, dt)
    }
    h.sx = damp(h.sx, touch || live.still ? 0 : h.px, 2, dt)
    h.sy = damp(h.sy, touch || live.still ? 0 : h.py, 2, dt)

    const c = (cam.current ??= { ...target, dist: target.dist * (live.still || hadIntro ? 1 : 1.35), turn: target.turn - (live.still || hadIntro ? 0 : 0.7) })
    for (const k of Object.keys(target) as (keyof typeof target)[]) c[k] = damp(c[k], target[k], k === 'cx' || k === 'cy' ? 6 : 1.9, dt)
    const turn = c.turn + h.turn + h.sx * 0.14 + (live.still ? 0 : Math.sin(time * 0.16) * 0.1)
    const rise = THREE.MathUtils.clamp(c.rise + h.sy * 0.07, 0.03, 1.2)
    camera.position.set(c.x + Math.sin(turn) * Math.cos(rise) * c.dist, c.y + Math.sin(rise) * c.dist, c.z + Math.cos(turn) * Math.cos(rise) * c.dist)
    camera.lookAt(c.x, c.y, c.z)
    // After the opening, the house comes in from the side the words don't.
    const e = entrance.current
    if (live.still) e.t = 1
    else if (!introPlaying() && e.t < 1) e.t = Math.min(1, e.t + Math.min(dt, 0.04) / 1.7)
    const aside = (1 - Math.max(0, e.t)) ** 4 * 0.75 * (getLang() === 'ur' ? -1 : 1)
    ;(camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, (0.5 - c.cx - aside) * size.width, (0.5 - c.cy) * size.height, size.width, size.height)

    // The lights travel with the camera's subject.
    const sun = key.current!
    const r = c.radius * 1.5
    const from = c.turn - 1
    sun.position.set(c.x + Math.sin(from) * r * 1.5, r * 1.75, c.z + Math.cos(from) * r * 1.5)
    sun.target.position.set(c.x, 0, c.z)
    sun.target.updateMatrixWorld()
    // Shadows are only drawn again when the light or an object has moved.
    const l = lit.current
    if (l.from.distanceTo(sun.position) + l.at.distanceTo(sun.target.position) + Math.abs(l.r - r) > r * 0.004) {
      l.from.copy(sun.position)
      l.at.copy(sun.target.position)
      l.r = r
      const box = sun.shadow.camera
      box.left = box.bottom = -r
      box.right = box.top = r
      box.near = 0.5
      box.far = r * 5
      box.updateProjectionMatrix()
      live.moved = true
    }
    sun.shadow.radius = touch ? 5 : 4
    sun.intensity = mix(2.9, 0.75, live.dark)
    sun.color.set('#fff6ea').lerp(new THREE.Color('#9db2ff'), live.dark)
    rim.current!.position.set(c.x + r, r * 0.8, c.z - r * 1.4)
    rim.current!.target.position.set(c.x, 0, c.z)
    rim.current!.target.updateMatrixWorld()
    rim.current!.intensity = mix(0.7, 2.2, live.dark)
    scene.environmentIntensity = mix(0.78, 0.33, live.dark)
    floor.current!.opacity = mix(0.2, 0.55, live.dark)

    const u = silk.uniforms
    u.uTime!.value = time
    u.uSize!.value.set(size.width, size.height)
    u.uRatio!.value = gl.getPixelRatio()
    u.uDark!.value = live.dark
    u.uStacked!.value = damp(u.uStacked!.value, stacked ? 1 : 0, 6, dt)
    u.uFlip!.value = damp(u.uFlip!.value, getLang() === 'ur' ? 1 : 0, 4, dt)
    u.uShift!.value = damp(u.uShift!.value, at, 1.4, dt)
    u.uGrain!.value = live.still ? 0 : Math.floor(time * 12) % 60
  }, -1)

  // Everything is prepared in the background first, so nothing freezes when a new object comes into view.
  const prepared = useRef(false)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    live.moved = true
    const go = () => {
      prepared.current = true
      invalidate()
    }
    const timer = setTimeout(go, 4000)
    gl.compileAsync(scene, camera).then(go, go)
    return () => clearTimeout(timer)
  }, [gl, scene, camera, invalidate])

  useFrame(() => {
    if (!prepared.current) return
    if (live.moved) gl.shadowMap.needsUpdate = true
    live.moved = false
    gl.render(scene, camera)
    if (!drawn.current) {
      drawn.current = true
      requestAnimationFrame(sceneReady)
    }
  }, 1)

  return (
    <>
      <mesh geometry={silkPlane} material={silk} renderOrder={-10} frustumCulled={false} />
      <directionalLight ref={key} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0008} shadow-normalBias={0.09} shadow-blurSamples={touch ? 8 : 12} />
      <directionalLight ref={rim} color="#b9c6ff" />
      <mesh rotation-x={-Math.PI / 2} receiveShadow renderOrder={-5}>
        <planeGeometry args={[400, 400]} />
        <shadowMaterial ref={floor} transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </>
  )
}
