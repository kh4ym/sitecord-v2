import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type PointerEvent } from 'react'
import * as THREE from 'three'
import { buildModel, type Finish, type HouseShape } from './model.ts'

const COLORS: Record<Finish, string> = {
  card: '#fbfaf7',
  slab: '#d8d3c8',
  column: '#bdb6a8',
  opening: '#2a2927',
  glass: '#6f86fa',
  wood: '#4e4b45',
  sheet: '#2447f5',
  lawn: '#c9d1bd',
  leaf: '#a9b69a',
}
const PAVING = '#cfc9bd'
const CURRENT = new THREE.Color('#5d77f8')
const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
const ease = (t: number) => 1 - (1 - t) ** 3

interface Props extends HouseShape {
  /** How far to build, in stages: 3.45 is 45% through the fourth stage. */
  position: number
  spin?: boolean
}

export default function HouseCanvas({ widthFt, depthFt, floors, position, spin = false }: Props) {
  const model = useMemo(() => buildModel({ widthFt, depthFt, floors }), [widthFt, depthFt, floors])
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const turn = useRef({ angle: 0.62, velocity: 0, dragging: false, x: 0, wake: () => {} })

  // Sideways drags turn the house; vertical swipes still scroll the page.
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    Object.assign(turn.current, { dragging: true, x: e.clientX, velocity: 0 })
  }
  const move = (e: PointerEvent) => {
    const t = turn.current
    if (!t.dragging) return
    t.velocity = (e.clientX - t.x) * 0.008
    t.angle += t.velocity
    t.x = e.clientX
    t.wake()
  }
  const up = () => {
    turn.current.dragging = false
    turn.current.wake()
  }
  return (
    <div className="size-full cursor-grab touch-pan-y active:cursor-grabbing" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <Canvas flat shadows="percentage" frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 28, near: 1, far: 400 }} gl={{ alpha: true, powerPreference: 'low-power' }}>
        <hemisphereLight args={['#ffffff', '#cfc9bd', 1.9]} />
        <Sun reach={Math.max(model.plotW, model.plotD, model.height)} />
        <Framing height={model.height} plotW={model.plotW} plotD={model.plotD} />
        <House model={model} position={position} spin={spin && !still} still={still} turn={turn} />
      </Canvas>
    </div>
  )
}

function Sun({ reach }: { reach: number }) {
  return (
    <directionalLight position={[reach * 0.9, reach * 1.5, reach]} intensity={1.7} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.05}>
      <orthographicCamera attach="shadow-camera" args={[-reach, reach, reach, -reach, 1, reach * 5]} />
    </directionalLight>
  )
}

/** Fits the whole plot in view at any angle, whatever the shape of the screen. */
function Framing({ height, plotW, plotD }: { height: number; plotW: number; plotD: number }) {
  const { camera, size, invalidate } = useThree()
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const half = THREE.MathUtils.degToRad(cam.fov / 2)
    const radius = Math.hypot(plotW, plotD) / 2
    const tall = (height * 0.86 + radius * 1.05) / 2 / Math.tan(half)
    const wide = radius / (Math.tan(half) * (size.width / size.height))
    const distance = Math.max(tall, wide) * 1.06 + radius * 0.4
    cam.position.set(0, height * 0.42 + distance * 0.46, distance * 0.89)
    cam.lookAt(0, height * 0.36, 0)
    cam.updateProjectionMatrix()
    invalidate()
  }, [camera, size, height, plotW, plotD, invalidate])
  return null
}

interface HouseProps {
  model: ReturnType<typeof buildModel>
  position: number
  spin: boolean
  still: boolean
  turn: React.RefObject<{ angle: number; velocity: number; dragging: boolean; wake: () => void }>
}
function House({ model, position, spin, still, turn }: HouseProps) {
  const group = useRef<THREE.Group>(null)
  const parts = useRef<THREE.Group>(null)
  const shown = useRef(still ? position : 0)
  const { invalidate } = useThree()
  const materials = useMemo(
    () => model.parts.map((p) => new THREE.MeshStandardMaterial({ color: COLORS[p.finish], roughness: p.finish === 'glass' ? 0.25 : 0.9 })),
    [model],
  )
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  useEffect(() => {
    turn.current.wake = invalidate
    invalidate()
  }, [position, model, invalidate, turn])

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const t = turn.current
    if (!t.dragging) {
      t.angle += t.velocity + (spin ? delta * 0.14 : 0)
      t.velocity *= 0.92
      if (Math.abs(t.velocity) < 0.0004) t.velocity = 0
    }
    group.current!.rotation.y = t.angle

    const gap = position - shown.current
    shown.current = still || Math.abs(gap) < 0.004 ? position : shown.current + Math.sign(gap) * Math.min(Math.abs(gap), delta * Math.max(0.5, Math.abs(gap) * 1.6))
    const stage = Math.floor(position)
    const finished = position >= model.stages
    model.parts.forEach((p, i) => {
      const mesh = parts.current!.children[i] as THREE.Mesh
      const grown = THREE.MathUtils.clamp((shown.current - p.start) / (p.end - p.start), 0, 1)
      mesh.visible = grown > 0
      mesh.scale.set(p.size[0], Math.max(0.001, p.size[1] * ease(grown)), p.size[2])
      // The stage under way is tinted blue, so progress reads at a glance.
      const tint = !finished && Math.floor(p.start) === stage && (p.finish === 'card' || p.finish === 'slab' || p.finish === 'column')
      const color = materials[i]!.color.set(p.finish === 'sheet' && shown.current >= 1 ? PAVING : COLORS[p.finish])
      if (tint) color.lerp(CURRENT, 0.8)
    })
    if (spin || t.velocity || shown.current !== position) invalidate()
  })

  return (
    <group ref={group}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[model.plotW * 3, model.plotD * 2.4]} />
        <shadowMaterial opacity={0.16} />
      </mesh>
      <mesh position-y={-0.32} receiveShadow>
        <boxGeometry args={[model.plotW + 1.4, 0.3, model.plotD + 1.4]} />
        <meshStandardMaterial color="#e9e5dc" roughness={1} />
      </mesh>
      <group ref={parts}>
        {model.parts.map((p, i) => (
          <mesh key={i} geometry={box} material={materials[i]} position={[p.at[0], p.at[1], p.at[2]]} castShadow={p.finish !== 'sheet'} receiveShadow />
        ))}
      </group>
      <Outline model={model} position={position} />
    </group>
  )
}

/** Thin blue frames where the unbuilt floors will be. */
function Outline({ model, position }: { model: HouseProps['model']; position: number }) {
  const { w, d, z, storey, base } = model.body
  const geometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, storey, d)), [w, d, storey])
  useEffect(() => () => geometry.dispose(), [geometry])
  const floors = model.stages - 4
  return Array.from({ length: floors }, (_, f) =>
    position < 3 + f ? (
      <lineSegments key={f} geometry={geometry} position={[0, base + f * storey + storey / 2, z]}>
        <lineBasicMaterial color="#2447f5" transparent opacity={0.5} />
      </lineSegments>
    ) : null,
  )
}
