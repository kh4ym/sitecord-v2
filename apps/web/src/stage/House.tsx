import { useFrame, useThree } from '@react-three/fiber'
import { hadIntro } from '../lib/intro.ts'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { STOREY, buildHouse, type Finish, type HouseModel } from './houseModel.ts'
import { live, damp } from './live.ts'
import { getStage, useStage } from './store.ts'
import { brickBump, brickColor, plasterBump, random, timberColor } from './textures.ts'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const settle = (t: number) => 1 - (1 - t) ** 4

/** One plain box, stretched to fit every piece of a house. It stands on its underside. */
const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
const SOFT = new RoundedBoxGeometry(1, 1, 1, 1, 0.1).translate(0, 0.5, 0)

/** Textures at real-world scale, so bricks are brick-sized however far the box is stretched. */
const realScale: THREE.Material['onBeforeCompile'] = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_vertex>',
    `vec3 real = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vec2 realUv = abs(normal.x) > 0.5 ? real.zy : abs(normal.y) > 0.5 ? real.xz : real.xy;
    #define uv realUv
    #include <uv_vertex>
    #undef uv`,
  )
}

// Shared by every house, so changing the plot only rebuilds shapes.
let shared: ReturnType<typeof makeMaterials> | undefined
/** What the last house looked like, so a new shape carries on from it instead of starting again. */
let previous: { built: number; floors: number } | undefined

function makeMaterials() {
  const bump = plasterBump()
  const brick = brickColor()
  const brickRelief = brickBump()
  const wood = timberColor()
  const std = (p: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(p)
    if (p.map || p.bumpMap) m.onBeforeCompile = realScale
    return m
  }
  const finishes: Record<Finish, THREE.MeshStandardMaterial> = {
    wall: std({ color: '#f4f1ea', roughness: 0.92, bumpMap: bump, bumpScale: 0.6 }),
    concrete: std({ color: '#c9c5bd', roughness: 0.8, bumpMap: bump, bumpScale: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#8fa3d8', emissive: '#ff9d3c', emissiveIntensity: 0, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.34, envMapIntensity: 2.2, clearcoat: 1, depthWrite: false }),
    frame: std({ color: '#1c1d22', roughness: 0.42, metalness: 0.7 }),
    timber: std({ color: '#ffffff', map: wood, roughness: 0.6 }),
    lawn: std({ color: '#7f9468', roughness: 1, bumpMap: bump, bumpScale: 4 }),
    paving: std({ color: '#a9a59c', roughness: 0.9, bumpMap: bump }),
    base: std({ color: '#e6e1d7', roughness: 0.62 }),
    fabric: std({ color: '#2447f5', roughness: 0.95 }),
    linen: std({ color: '#f4f1ea', roughness: 0.95 }),
    lamp: std({ color: '#fff4dd', emissive: '#ffd9a0', emissiveIntensity: 0.4 }),
  }
  const masonry = std({ color: '#ffffff', map: brick, bumpMap: brickRelief, bumpScale: 2, roughness: 0.95 })
  const now = new THREE.MeshPhysicalMaterial({ color: '#2447f5', roughness: 0.35, clearcoat: 0.6, transparent: true, opacity: 0.86 })
  return { ...finishes, masonry, now }
}
type Look = keyof ReturnType<typeof makeMaterials>

/** Everything made of the same material is drawn in one go, however many pieces it is. */
function makeBatches(model: HouseModel, materials: ReturnType<typeof makeMaterials>) {
  const count = (...of: Finish[]) => model.parts.filter((p) => of.includes(p.finish)).length
  const group = new THREE.Group()
  const batches = {} as Record<Look, THREE.InstancedMesh>
  for (const look of Object.keys(materials) as Look[]) {
    const n = look === 'masonry' ? count('wall') : look === 'now' ? count('wall', 'concrete') : count(look)
    const plinth = model.parts[0]!
    const shape = look === 'base' ? new RoundedBoxGeometry(...plinth.size, 3, plinth.round).translate(0, plinth.size[1] / 2, 0) : look === 'fabric' || look === 'linen' ? SOFT : BOX
    const mesh = (batches[look] = new THREE.InstancedMesh(shape, materials[look], n))
    mesh.castShadow = look !== 'glass' && look !== 'lamp'
    mesh.receiveShadow = look !== 'glass'
    mesh.frustumCulled = false
    mesh.count = 0
    group.add(mesh)
  }
  const dispose = () => {
    batches.base.geometry.dispose()
    for (const b of Object.values(batches)) b.dispose()
  }
  return { group, batches, dispose }
}
const matrix = new THREE.Matrix4()

export function House() {
  const shape = useStage((s) => s.shape)
  const model = useMemo(() => buildHouse(shape), [shape])
  return <Model key={`${shape.widthFt}x${shape.depthFt}x${shape.floors}`} model={model} />
}

function Model({ model }: { model: HouseModel }) {
  const { invalidate } = useThree()
  const materials = (shared ??= makeMaterials())
  const { group, batches, dispose } = useMemo(() => makeBatches(model, materials), [model, materials])
  const outline = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(model.w, STOREY, model.d)), [model])
  const lines = useRef<THREE.Group>(null)
  const trees = useRef<THREE.Group>(null)
  const lights = useRef<THREE.Group>(null)
  const shown = useRef({ built: 0, lift: live.openness, key: '' })
  useMemo(() => {
    const { built } = getStage()
    // After the opening the house glides in finished: building it at the same time would be too much at once.
    if (live.still || (!previous && hadIntro)) shown.current.built = built
    else if (!previous) shown.current.built = Math.max(0, built - 1.6)
    // With a new number of floors, building resumes from the last floor both houses share.
    else if (previous.floors !== model.floors) shown.current.built = Math.min(built, previous.built, 1.9 + Math.min(previous.floors, model.floors))
    else shown.current.built = previous.built
  }, [model])

  useEffect(() => {
    live.radius.house = model.radius
    live.height.house = model.height
    shown.current.key = ''
    invalidate()
    return dispose
  }, [model, dispose, invalidate])

  useFrame((_, dt) => {
    const stage = getStage()
    const s = shown.current
    const gap = stage.built - s.built
    // Construction runs at a steady pace, a little quicker when there is a lot to catch up on.
    s.built = live.still || Math.abs(gap) < 0.002 ? stage.built : s.built + Math.sign(gap) * Math.min(Math.abs(gap), Math.min(dt, 0.05) * Math.max(0.5, Math.abs(gap) * 1.8))
    previous = { built: s.built, floors: model.floors }
    s.lift = damp(s.lift, live.openness * (stage.lifted ? 1 : 0), 2.6, dt)
    if (s.lift < 0.0005) s.lift = 0

    materials.lamp.emissiveIntensity = 0.4 + live.dark * 2.6
    materials.glass.opacity = 0.34 + live.dark * 0.08
    materials.glass.emissiveIntensity = live.dark * 0.85
    lights.current!.children.forEach((l, i) => {
      const light = l as THREE.PointLight
      light.position.y = 1.35 + i * STOREY + i * s.lift * 2.4
      light.intensity = live.dark * 26 * clamp01((s.built - model.finishing - 0.5) * 3)
    })

    const key = `${s.built.toFixed(4)},${s.lift.toFixed(4)},${stage.highlight}`
    if (key === s.key) return
    s.key = key
    live.moved = true
    const current = Math.floor(stage.built)
    const busy = stage.highlight && stage.built < model.floors + 4
    for (const b of Object.values(batches)) b.count = 0
    for (const p of model.parts) {
      const t = settle(clamp01((s.built - p.start) / (p.end - p.start))) * (p.inside ? clamp01(s.lift * 12) : 1)
      if (t <= 0.001) continue
      const structure = p.finish === 'wall' || p.finish === 'concrete'
      let look: Look = p.finish
      if (busy && structure && Math.floor(p.start) === current) look = 'now'
      // Plaster sweeps across the brickwork from one corner to the other.
      else if (p.finish === 'wall' && s.built <= model.finishing + 0.42 * clamp01((p.at[0] / model.plotW + p.at[1] / model.height + 0.5) / 2)) look = 'masonry'
      const [w, h, d] = look === 'base' ? [1, 1, 1] : p.size
      matrix.makeScale(w, h * t, d).setPosition(p.at[0], p.at[1] + (1 - t) * 0.9 + p.level * s.lift * 2.4, p.at[2])
      batches[look].setMatrixAt(batches[look].count++, matrix)
    }
    for (const b of Object.values(batches)) {
      b.visible = b.count > 0
      b.instanceMatrix.needsUpdate = true
    }
    lines.current!.children.forEach((l, f) => {
      l.visible = s.built < 3 + f
      l.position.y = 0.45 + (f + 0.5) * STOREY + f * s.lift * 2.4
    })
    const grown = settle(clamp01((s.built - model.finishing - 0.8) * 5))
    trees.current!.visible = grown > 0
    trees.current!.children.forEach((c) => c.scale.setScalar(Math.max(0.001, grown)))
  })

  return (
    <group>
      <primitive object={group} />
      <group ref={lines}>
        {Array.from({ length: model.floors }, (_, f) => (
          <lineSegments key={f} geometry={outline} position={[0, 0, model.z]}>
            <lineBasicMaterial color="#4a66f7" transparent opacity={0.6} />
          </lineSegments>
        ))}
      </group>
      <group ref={trees}>
        {model.trees.map((t, i) => (
          <Tree key={i} {...t} seed={i + 4} />
        ))}
      </group>
      <group ref={lights}>
        {Array.from({ length: Math.min(3, model.floors) }, (_, f) => (
          <pointLight key={f} position={[0, 1.35, model.z + model.d * 0.22]} color="#ffc37a" distance={4.6} decay={1.4} />
        ))}
      </group>
    </group>
  )
}

const LEAF = new THREE.OctahedronGeometry(0.25)

/** A trunk under a cloud of leaves, with a dark heart so the sky doesn't show through. */
function Tree({ at, tall, wide, seed }: { at: readonly [number, number, number]; tall: number; wide: number; seed: number }) {
  const leaves = useRef<THREE.InstancedMesh>(null)
  const n = Math.round(232 * wide ** 1.6)
  useEffect(() => {
    const r = random(seed)
    const m = new THREE.Object3D()
    const color = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const c = r() * 2 - 1
      const s = Math.sqrt(1 - c * c)
      const reach = wide * (0.55 + 0.45 * Math.cbrt(r())) * (1 + 0.18 * Math.sin(a * 3 + c * 4))
      m.position.set(Math.cos(a) * s * reach, tall - wide + c * reach * 0.9, Math.sin(a) * s * reach)
      m.rotation.set(r() * 6, r() * 6, r() * 6)
      m.scale.set(0.7 + r() * 0.7, 0.22, 0.4 + r() * 0.35)
      m.updateMatrix()
      leaves.current!.setMatrixAt(i, m.matrix)
      leaves.current!.setColorAt(i, color.setHSL(0.25 + r() * 0.04, 0.2 + r() * 0.12, 0.2 + r() * 0.16))
    }
    leaves.current!.instanceMatrix.needsUpdate = true
    leaves.current!.instanceColor!.needsUpdate = true
  }, [n, seed, tall, wide])
  return (
    <group position={[...at]}>
      <mesh castShadow position-y={(tall - wide) / 2}>
        <cylinderGeometry args={[0.05, 0.1, tall - wide, 6]} />
        <meshStandardMaterial color="#5c4a3a" roughness={0.9} />
      </mesh>
      <mesh position-y={tall - wide} scale-y={0.9}>
        <icosahedronGeometry args={[wide * 0.72, 1]} />
        <meshStandardMaterial color="#2f3d22" roughness={1} />
      </mesh>
      <instancedMesh ref={leaves} args={[LEAF, undefined, n]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
    </group>
  )
}
