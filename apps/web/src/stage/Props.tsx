import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { subscribeLang } from '../lib/lang.ts'
import { damp, live } from './live.ts'
import { getStage, useStage } from './store.ts'
import { cementLabel, drawPhone, paint, plasterBump, random, receipt, timberColor } from './textures.ts'

/** Redraws once the page's fonts are ready, so labels use the right letters. */
function useFontsReady() {
  const [ready, setReady] = useState(document.fonts.status === 'loaded')
  useEffect(() => {
    Promise.all(['500 40px "Bodoni Moda Variable"', '200 40px "Nunito Variable"', '800 40px "Nunito Variable"'].map((f) => document.fonts.load(f))).then(() => setReady(true))
  }, [])
  return ready
}

// ---------- Building materials, with the receipt that came with them ----------

type Spot = [number, number, number]
const SLATS: Spot[] = [-1.3, -0.65, 0, 0.65, 1.3].map((z) => [0, 0.4, z])
const BLOCKS: Spot[] = [-2, 0, 2].map((x) => [x, 0.17, 0])
const RODS: Spot[] = Array.from({ length: 13 }, (_, i) => {
  const ring = i === 0 ? 0 : i < 7 ? 1 : 2
  const a = i * 1.047 + ring
  return [-3.75 + Math.cos(a) * ring * 0.17, 0.42 + Math.sin(a) * ring * 0.17, 0.1 + (i % 3) * 0.12]
})

/** Copies of one shape, drawn in one go. */
function Many({ geometry, at, children }: { geometry: THREE.BufferGeometry; at: Spot[]; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    at.forEach((p, i) => ref.current!.setMatrixAt(i, m.makeTranslation(...p)))
    ref.current!.instanceMatrix.needsUpdate = true
  }, [at])
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, at.length]} castShadow receiveShadow frustumCulled={false}>
      {children}
    </instancedMesh>
  )
}

export function Materials() {
  const ready = useFontsReady()
  const bricks = useRef<THREE.InstancedMesh>(null)
  const made = useMemo(() => {
    const bag = new THREE.BoxGeometry(3.3, 0.8, 2.1, 14, 4, 10)
    const p = bag.attributes.position!
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 1.65
      const y = p.getY(i) / 0.4
      const z = p.getZ(i) / 1.05
      const puff = Math.sqrt(Math.max(0, (1 - x ** 6) * (1 - z ** 6)))
      p.setXYZ(i, p.getX(i) * (1 - 0.05 * z * z), y * (0.1 + 0.36 * puff) + 0.02 * Math.sin(x * 9 + z * 5) * puff, p.getZ(i) * (1 - 0.07 * x * x))
    }
    bag.computeVertexNormals()
    const paper = new THREE.PlaneGeometry(2.3, 4.95, 1, 30)
    const q = paper.attributes.position!
    for (let i = 0; i < q.count; i++) {
      // Hangs over the front of the pallet, then curls out along the ground.
      const s = 2.475 - q.getY(i)
      const [y, z] = s < 0.7 ? [2.62, s] : s < 2.9 ? [2.62 - (s - 0.7) * 1.02, 0.78 + (s - 0.7) * 0.16] : [0.376 - 0.33 * Math.sin(Math.min(1, (s - 2.9) / 0.9) * 1.57), 1.13 + (s - 2.9) * 0.86]
      q.setXYZ(i, q.getX(i), y + (s > 4 ? (s - 4) ** 2 * 0.32 : 0), z)
    }
    paper.computeVertexNormals()
    return { bag, paper, brick: new THREE.BoxGeometry(0.92, 0.3, 0.44), slat: new THREE.BoxGeometry(5, 0.14, 0.5), block: new THREE.BoxGeometry(0.45, 0.33, 3.1), rod: new THREE.CylinderGeometry(0.085, 0.085, 6.4, 8).rotateX(Math.PI / 2), bump: plasterBump(), wood: timberColor() }
  }, [])
  const label = useMemo(cementLabel, [ready])
  const slip = useMemo(receipt, [ready])

  const COUNT = 5 * 6 * 7 - 9
  useEffect(() => {
    const r = random(31)
    const m = new THREE.Object3D()
    const c = new THREE.Color()
    let i = 0
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 5; x++)
        for (let z = 0; z < 6; z++) {
          if (i >= COUNT) break
          const turned = y % 2 === 1
          m.position.set((x - 2) * 0.96 + r() * 0.03 + (turned ? 0.06 : 0), 0.62 + y * 0.315, (z - 2.5) * 0.47 + r() * 0.03)
          m.rotation.set(0, (r() - 0.5) * 0.05, 0)
          m.updateMatrix()
          bricks.current!.setMatrixAt(i, m.matrix)
          bricks.current!.setColorAt(i++, c.setHSL(0.035 + r() * 0.02, 0.4 + r() * 0.12, 0.36 + r() * 0.12))
        }
    bricks.current!.instanceMatrix.needsUpdate = true
    bricks.current!.instanceColor!.needsUpdate = true
  }, [COUNT])

  return (
    <group rotation-y={-0.12}>
      <Many geometry={made.slat} at={SLATS}>
        <meshStandardMaterial map={made.wood} color="#e8d2b4" roughness={0.85} />
      </Many>
      <Many geometry={made.block} at={BLOCKS}>
        <meshStandardMaterial map={made.wood} color="#cdb596" roughness={0.9} />
      </Many>
      <instancedMesh ref={bricks} args={[made.brick, undefined, COUNT]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.94} bumpMap={made.bump} bumpScale={2} />
      </instancedMesh>
      <mesh geometry={made.paper} position={[-0.5, 0.12, 0.86]} castShadow receiveShadow>
        <meshStandardMaterial map={slip} side={THREE.DoubleSide} roughness={0.75} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={made.bag} position={[4.7 + (i % 2) * 0.12, 0.42 + i * 0.74, -0.35]} rotation-y={0.3 + i * 0.13} castShadow receiveShadow>
          <meshStandardMaterial map={label} roughness={0.88} bumpMap={made.bump} bumpScale={1} />
        </mesh>
      ))}
      <Many geometry={made.rod} at={RODS}>
        <meshStandardMaterial color="#8d8f96" metalness={0.9} roughness={0.38} />
      </Many>
      {[-1.7, 1.9].map((z) => (
        <mesh key={z} position={[-3.75, 0.42, z]}>
          <torusGeometry args={[0.46, 0.03, 6, 24]} />
          <meshStandardMaterial color="#2447f5" roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

// ---------- The phone, showing real notifications once signed in ----------

/** Counts font arrivals: Urdu letters load only when Urdu is chosen. */
function useFontArrivals() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const more = () => setN((x) => x + 1)
    document.fonts.addEventListener('loadingdone', more)
    const off = subscribeLang(more)
    return () => {
      document.fonts.removeEventListener('loadingdone', more)
      off()
    }
  }, [])
  return n
}

export function Phone() {
  const arrivals = useFontArrivals()
  const notes = useStage((s) => s.notes)
  const ready = useFontsReady()
  const { invalidate } = useThree()
  const body = useRef<THREE.Group>(null)
  const bump = useRef(0)
  const screen = useMemo(() => paint(720, 1500, () => {}), [])
  const first = useRef(true)
  useEffect(() => {
    const canvas = screen.image as HTMLCanvasElement
    drawPhone(canvas.getContext('2d')!, canvas.width, canvas.height, notes)
    screen.needsUpdate = true
    if (!first.current) bump.current = 1 // a new alert gives the phone a small nudge
    first.current = false
    invalidate()
  }, [notes, ready, arrivals, screen, invalidate])

  const made = useMemo(() => {
    const rounded = (w: number, h: number, r: number) => {
      const s = new THREE.Shape()
      s.moveTo(-w / 2 + r, -h / 2)
      s.lineTo(w / 2 - r, -h / 2)
      s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false)
      s.lineTo(w / 2, h / 2 - r)
      s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false)
      s.lineTo(-w / 2 + r, h / 2)
      s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false)
      s.lineTo(-w / 2, -h / 2 + r)
      s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false)
      return s
    }
    const shell = new THREE.ExtrudeGeometry(rounded(3.9, 8.2, 0.68), { depth: 0.26, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 6, curveSegments: 24 })
    shell.translate(0, 0, -0.13)
    const glass = new THREE.ShapeGeometry(rounded(3.74, 7.95, 0.62), 24)
    const uv = glass.attributes.uv!
    const p = glass.attributes.position!
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.74 + 0.5, p.getY(i) / 7.95 + 0.5)
    return { shell, glass }
  }, [])

  useFrame(({ clock }, dt) => {
    bump.current = damp(bump.current, 0, 3, dt)
    const t = live.still ? 0 : clock.elapsedTime
    const b = bump.current
    if (!live.still) live.moved = true
    body.current!.position.y = 5.2 + Math.sin(t * 0.7) * 0.16 + b * 0.5
    body.current!.rotation.set(-0.1 + Math.sin(t * 0.5) * 0.02, -0.06 + Math.sin(t * 0.4) * 0.05, -0.05 + Math.sin(b * 26) * b * 0.05)
  })
  return (
    <group ref={body} position-y={5.2}>
      <mesh geometry={made.shell} castShadow>
        <meshPhysicalMaterial color="#c9ccd6" metalness={1} roughness={0.26} clearcoat={0.4} />
      </mesh>
      <mesh geometry={made.glass} position-z={0.225}>
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      <mesh geometry={made.glass} position-z={0.232}>
        <meshPhysicalMaterial color="#000" transparent opacity={0.1} roughness={0.03} clearcoat={1} envMapIntensity={1.3} />
      </mesh>
      <mesh position={[0, 3.62, 0.24]} rotation-z={Math.PI / 2}>
        <capsuleGeometry args={[0.13, 0.62, 8, 16]} />
        <meshBasicMaterial color="#050507" />
      </mesh>
      {[1.6, 0.7].map((y) => (
        <mesh key={y} position={[2.05, y, 0]}>
          <boxGeometry args={[0.07, 0.7, 0.13]} />
          <meshStandardMaterial color="#b3b6c2" metalness={1} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

// ---------- Hard hats, one for each person ----------

function hatGeometry() {
  // Turn a profile into a dome, then stretch it long and pull the front into a peak.
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2)
    profile.push(new THREE.Vector2(Math.sin(a) ** 0.92 * 1.22, Math.cos(a) * 1.28 + 0.16))
  }
  profile.push(new THREE.Vector2(1.25, 0.1), new THREE.Vector2(1.36, 0.05), new THREE.Vector2(1.52, 0.02), new THREE.Vector2(1.55, -0.02), new THREE.Vector2(1.5, -0.05), new THREE.Vector2(1.24, -0.01), new THREE.Vector2(1.18, 0.14))
  const dome = new THREE.LatheGeometry(profile, 72)
  const p = dome.attributes.position!
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i)
    let y = p.getY(i)
    let z = p.getZ(i)
    const r = Math.hypot(x, z)
    const rim = THREE.MathUtils.smoothstep(r, 1.24, 1.54)
    const front = Math.max(0, z / (r || 1)) ** 2.2
    z *= 1.17
    x *= 0.98
    z += rim * front * 0.62
    y -= rim * front * 0.16
    // Three raised ribs along the crown.
    if (y > 0.3) {
      const crown = THREE.MathUtils.smoothstep(y, 0.35, 0.8)
      const rib = Math.exp(-((x / 0.13) ** 2)) + 0.75 * (Math.exp(-(((x - 0.42) / 0.09) ** 2)) + Math.exp(-(((x + 0.42) / 0.09) ** 2)))
      y += rib * crown * 0.075
    }
    p.setXYZ(i, x, y, z)
  }
  dome.computeVertexNormals()
  return dome
}

const before = new THREE.Vector3()

export function Hats() {
  const hats = useStage((s) => s.hats)
  const dome = useMemo(hatGeometry, [])
  const group = useRef<THREE.Group>(null)
  const list = hats.slice(0, 5)
  useEffect(() => void (live.moved = true), [hats])
  const spread = (i: number) => i - (list.length - 1) / 2
  useFrame(({ clock }, dt) => {
    const { picked } = getStage()
    const t = live.still ? 0 : clock.elapsedTime
    group.current!.children.forEach((hat, i) => {
      before.copy(hat.position)
      const on = picked === i
      const k = spread(i)
      const rest = picked === null ? 0 : on ? 1 : -0.35
      hat.position.x = damp(hat.position.x, k * 3.1, 3, dt)
      hat.position.y = damp(hat.position.y, on ? 1.5 + Math.sin(t * 0.9) * 0.1 : 0.06, 3, dt)
      hat.position.z = damp(hat.position.z, -Math.abs(k) * 1.1 + rest * 1.6, 3, dt)
      hat.rotation.y = damp(hat.rotation.y, on ? 0.35 : 0.42 - k * 0.2, 3, dt)
      hat.rotation.x = damp(hat.rotation.x, on ? 0.12 : 0, 3, dt)
      if (before.distanceToSquared(hat.position) > 1e-9) live.moved = true
    })
  })
  return (
    <group ref={group}>
      {list.map((color, i) => (
        <group key={i} position={[spread(i) * 3.1, 0.06, -Math.abs(spread(i)) * 1.1]} scale={1.15}>
          <mesh geometry={dome} castShadow receiveShadow>
            <meshPhysicalMaterial color={color} roughness={0.34} clearcoat={0.9} clearcoatRoughness={0.16} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.62, 1.36]} rotation-x={-0.35}>
            <circleGeometry args={[0.2, 24]} />
            <meshStandardMaterial color={color === '#2447f5' ? '#ffffff' : '#2447f5'} roughness={0.5} />
          </mesh>
          <mesh position-y={0.2} scale={[0.98, 1, 1.17]}>
            <cylinderGeometry args={[1.08, 1.1, 0.24, 32, 1, true]} />
            <meshStandardMaterial color="#17181c" roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
