import { useFrame, useThree } from '@react-three/fiber'
import { hadIntro } from '../lib/intro.ts'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { STOREY, buildHouse, type Finish, type HouseModel, type Part } from './houseModel.ts'
import { live, damp } from './live.ts'
import { getStage, useStage } from './store.ts'
import { brickBump, brickColor, plasterBump, random, timberColor } from './textures.ts'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const settle = (t: number) => 1 - (1 - t) ** 4

/** A box with softened edges, textured at real-world scale so bricks are brick-sized everywhere. */
function block({ size, round }: Part): THREE.BufferGeometry {
  const r = Math.min(round ?? 0.02, Math.min(...size) * 0.45)
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], round && round > 0.06 ? 4 : 1, r)
  g.translate(0, size[1] / 2, 0)
  const pos = g.attributes.position!
  const nor = g.attributes.normal!
  const uv = g.attributes.uv!
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i))
    const ny = Math.abs(nor.getY(i))
    const nz = Math.abs(nor.getZ(i))
    if (nx > ny && nx > nz) uv.setXY(i, pos.getZ(i), pos.getY(i))
    else if (ny > nz) uv.setXY(i, pos.getX(i), pos.getZ(i))
    else uv.setXY(i, pos.getX(i), pos.getY(i))
  }
  return g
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
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)
  const finishes: Record<Finish, THREE.MeshStandardMaterial> = {
    wall: std({ color: '#f4f1ea', roughness: 0.92, bumpMap: bump, bumpScale: 0.6 }),
    concrete: std({ color: '#c9c5bd', roughness: 0.8, bumpMap: bump, bumpScale: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#8fa3d8', emissive: '#ff9d3c', emissiveIntensity: 0, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.34, envMapIntensity: 2.2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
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
  return { finishes, masonry, now }
}

export function House() {
  const shape = useStage((s) => s.shape)
  const model = useMemo(() => buildHouse(shape), [shape])
  return <Model key={`${shape.widthFt}x${shape.depthFt}x${shape.floors}`} model={model} />
}

function Model({ model }: { model: HouseModel }) {
  const { invalidate } = useThree()
  const materials = (shared ??= makeMaterials())
  const geometries = useMemo(() => {
    const cache = new Map<string, THREE.BufferGeometry>()
    return model.parts.map((p) => {
      const key = [...p.size.map((v) => v.toFixed(3)), p.round].join()
      if (!cache.has(key)) cache.set(key, block(p))
      return cache.get(key)!
    })
  }, [model])
  const outline = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(model.w, STOREY, model.d)), [model])
  const parts = useRef<THREE.Group>(null)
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
    invalidate()
    return () => new Set(geometries).forEach((g) => g.dispose())
  }, [model, geometries, invalidate])

  useFrame((_, dt) => {
    const stage = getStage()
    const s = shown.current
    const gap = stage.built - s.built
    // Construction runs at a steady pace, a little quicker when there is a lot to catch up on.
    s.built = live.still || Math.abs(gap) < 0.002 ? stage.built : s.built + Math.sign(gap) * Math.min(Math.abs(gap), Math.min(dt, 0.05) * Math.max(0.5, Math.abs(gap) * 1.8))
    previous = { built: s.built, floors: model.floors }
    s.lift = damp(s.lift, live.openness * (stage.lifted ? 1 : 0), 2.6, dt)
    if (s.lift < 0.0005) s.lift = 0

    materials.finishes.lamp.emissiveIntensity = 0.4 + live.dark * 2.6
    materials.finishes.glass.opacity = 0.34 + live.dark * 0.08
    materials.finishes.glass.emissiveIntensity = live.dark * 0.85
    lights.current!.children.forEach((l, i) => {
      const light = l as THREE.PointLight
      light.position.y = 1.35 + i * STOREY + i * s.lift * 2.4
      light.intensity = live.dark * 26 * clamp01((s.built - model.finishing - 0.5) * 3)
    })

    const key = `${s.built.toFixed(4)},${s.lift.toFixed(4)},${stage.highlight}`
    if (key === s.key) return
    s.key = key
    const current = Math.floor(stage.built)
    const busy = stage.highlight && stage.built < model.floors + 4
    model.parts.forEach((p, i) => {
      const mesh = parts.current!.children[i] as THREE.Mesh
      const t = settle(clamp01((s.built - p.start) / (p.end - p.start)))
      mesh.visible = t > 0.001
      if (!mesh.visible) return
      mesh.scale.y = Math.max(0.001, t)
      mesh.position.y = p.at[1] + (1 - t) * 0.9 + p.level * s.lift * 2.4
      const structure = p.finish === 'wall' || p.finish === 'concrete'
      if (busy && structure && Math.floor(p.start) === current) mesh.material = materials.now
      else if (p.finish === 'wall') {
        // Plaster sweeps across the brickwork from one corner to the other.
        const sweep = model.finishing + 0.42 * clamp01((p.at[0] / model.plotW + p.at[1] / model.height + 0.5) / 2)
        mesh.material = s.built > sweep ? materials.finishes.wall : materials.masonry
      }
    })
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
      <group ref={parts}>
        {model.parts.map((p, i) => (
          <mesh key={i} geometry={geometries[i]} material={materials.finishes[p.finish]} position={p.at} castShadow={p.finish !== 'glass' && p.finish !== 'lamp'} receiveShadow={p.finish !== 'glass'} />
        ))}
      </group>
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

/** A trunk under a cloud of a few hundred separate leaves. */
function Tree({ at, tall, wide, seed }: { at: readonly [number, number, number]; tall: number; wide: number; seed: number }) {
  const leaves = useRef<THREE.InstancedMesh>(null)
  const n = Math.round(900 * wide ** 1.6)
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
        <cylinderGeometry args={[0.05, 0.1, tall - wide, 10]} />
        <meshStandardMaterial color="#5c4a3a" roughness={0.9} />
      </mesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, n]} castShadow receiveShadow frustumCulled={false}>
        <sphereGeometry args={[0.13, 7, 5]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
    </group>
  )
}
