// A contemporary house as a list of parts. Every part knows when in the build it goes up
// (in stages: 2.5 is halfway through the ground floor) and which floor it lifts away with.
import type { HouseShape } from './store.ts'

export type Finish = 'wall' | 'concrete' | 'glass' | 'frame' | 'timber' | 'lawn' | 'paving' | 'base' | 'fabric' | 'linen' | 'lamp'
export interface Part {
  size: [number, number, number]
  /** Centre on the plan, and the height of the underside. */
  at: [number, number, number]
  start: number
  end: number
  finish: Finish
  level: number
  round?: number
  /** Furniture: only there once the floors lift. */
  inside?: boolean
}

const FT = 0.3048
const WALL = 0.26
const ROOM = 3
const SLAB = 0.3
export const STOREY = ROOM + SLAB
const FLOOR = 0.45

export function buildHouse({ widthFt, depthFt, floors }: HouseShape) {
  const plotW = widthFt * FT
  const plotD = depthFt * FT
  const w = plotW * 0.8
  const d = plotD * 0.6
  const z = -plotD * 0.13
  const front = z + d / 2
  const back = z - d / 2
  const finishing = floors + 3
  const parts: Part[] = []
  const add = (finish: Finish, level: number, start: number, end: number, size: Part['size'], at: Part['at'], round?: number) =>
    parts.push({ finish, level, start, end, size, at, round })
  const furnish = (...piece: Parameters<typeof add>) => (add(...piece), (parts.at(-1)!.inside = true))

  add('base', 0, -1, 0, [plotW + 1.6, 0.5, plotD + 1.6], [0, -0.5, 0], 0.24)
  add('concrete', 0, 1, 1.9, [w + 0.7, FLOOR, d + 0.7], [0, 0, z], 0.05)

  const bays = Math.max(3, Math.round(w / 3.2))
  const bay = w / bays
  const rows = Math.max(2, Math.round(d / 4))
  const row = d / rows

  for (let f = 0; f < floors; f++) {
    const s = 2 + f
    const y = FLOOR + f * STOREY
    /** A piece of wall along the x or z axis. */
    const slab = (axis: 'x' | 'z', finish: Finish, along: number, across: number, up: number, len: number, tall: number, thick = WALL, start = s + 0.4, end = s + 0.82) =>
      add(finish, f, start, end, axis === 'x' ? [len, tall, thick] : [thick, tall, len], axis === 'x' ? [along, y + up, across] : [across, y + up, along])
    const window = (axis: 'x' | 'z', along: number, across: number, len: number, open: number, sill: number, head: number, t: number) => {
      const pier = (len - open) / 2
      for (const side of [-1, 1]) slab(axis, 'wall', along + side * (open + pier) * 0.5, across, 0, pier, ROOM, WALL, s + 0.4 + t, s + 0.62 + t)
      if (sill > 0) slab(axis, 'wall', along, across, 0, open, sill, WALL, s + 0.4 + t, s + 0.55 + t)
      slab(axis, 'wall', along, across, head, open, ROOM - head, WALL, s + 0.62 + t, s + 0.72 + t)
      slab(axis, 'glass', along, across, sill, open, head - sill, 0.05, finishing + 0.5, finishing + 0.7)
      const inFront = (off: number) => across + off
      for (const side of [-1, 1]) slab(axis, 'frame', along + (side * (open - 0.07)) / 2, inFront(0), sill, 0.07, head - sill, 0.12, finishing + 0.5, finishing + 0.65)
      for (const up of [sill, head - 0.07]) slab(axis, 'frame', along, inFront(0), up, open, 0.07, 0.12, finishing + 0.5, finishing + 0.65)
    }

    for (let i = 0; i <= bays; i++)
      for (const at of [back, front])
        add('concrete', f, s + i * 0.02, s + 0.3 + i * 0.02, [0.34, ROOM, 0.34], [-w / 2 + i * bay, y, at], 0.03)
    for (let j = 1; j < rows; j++)
      for (const side of [-1, 1]) add('concrete', f, s + 0.05, s + 0.35, [0.34, ROOM, 0.34], [(side * w) / 2, y, back + j * row], 0.03)

    // Front: glass, solid and timber bays, shuffled from floor to floor.
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * bay
      const inner = bay - 0.34
      const kind = f === 0 && i === 0 ? 'door' : (['glass', 'solid', 'slats'] as const)[(i + f * 2) % 3]
      const t = i * 0.03
      if (kind === 'solid') window('x', x, front, inner, inner * 0.5, 0.8, 2.45, t)
      else if (kind === 'door') {
        window('x', x, front, inner, 1.5, 0, 2.55, t)
        add('timber', f, finishing + 0.6, finishing + 0.75, [1.36, 2.4, 0.09], [x, y, front + 0.02])
        add('frame', f, finishing + 0.7, finishing + 0.76, [0.05, 1.1, 0.08], [x + 0.5, y + 0.7, front + 0.1])
      } else {
        slab('x', 'wall', x, front, 2.68, inner, ROOM - 2.68, WALL, s + 0.6 + t, s + 0.72 + t)
        slab('x', 'glass', x, front - 0.02, 0, inner, 2.68, 0.05, finishing + 0.5, finishing + 0.7)
        for (let k = 0; k <= 3; k++) add('frame', f, finishing + 0.5, finishing + 0.65, [0.06, 2.68, 0.11], [x - inner / 2 + 0.03 + (k * (inner - 0.06)) / 3, y, front - 0.02])
        if (kind === 'slats') {
          const n = Math.round(inner / 0.24)
          for (let k = 0; k < n; k++) add('timber', f, finishing + 0.6 + k * 0.008, finishing + 0.7 + k * 0.008, [0.07, ROOM - 0.05, 0.2], [x - inner / 2 + ((k + 0.5) * inner) / n, y + 0.02, front + 0.32], 0.015)
        }
      }
      window('x', x, back, inner, inner * 0.42, 0.9, 2.35, t)
    }
    for (let j = 0; j < rows; j++)
      for (const side of [-1, 1]) window('z', back + (j + 0.5) * row, (side * w) / 2, row - 0.34, (j + f) % 2 ? 0.7 : row * 0.42, (j + f) % 2 ? 0.3 : 0.9, 2.45, j * 0.04)

    // Inside: a cross wall, stairs and a few pieces of furniture, seen when the floors lift.
    const mid = z - d * 0.08
    add('wall', f, s + 0.5, s + 0.84, [w * 0.52, ROOM, 0.16], [-w * 0.24, y, mid])
    add('wall', f, s + 0.5, s + 0.84, [0.16, ROOM, d * 0.3], [w * 0.14, y, back + d * 0.15])
    for (let k = 0; k < 9; k++) add('concrete', f, s + 0.7 + k * 0.015, s + 0.76 + k * 0.015, [1.15, 0.16 + k * 0.3, 0.3], [w * 0.34, y, back + 0.8 + k * 0.3], 0.02)
    const fit = [finishing + 0.4, finishing + 0.7] as const
    add('timber', f, fit[0], fit[1], [w - 0.5, 0.05, d - 0.5], [0, y, z], 0.01)
    if (f % 2 === 0) {
      furnish('fabric', f, ...fit, [2.5, 0.42, 1], [w * 0.1, y + 0.12, z + d * 0.16], 0.14)
      furnish('fabric', f, ...fit, [2.5, 0.85, 0.32], [w * 0.1, y + 0.12, z + d * 0.16 - 0.45], 0.12)
      furnish('linen', f, ...fit, [3.2, 0.04, 2.4], [w * 0.1, y + 0.05, z + d * 0.28], 0.01)
      furnish('timber', f, ...fit, [1.2, 0.34, 0.7], [w * 0.1, y + 0.06, z + d * 0.3], 0.05)
      furnish('linen', f, ...fit, [w * 0.36, 0.92, 0.65], [-w * 0.26, y, back + 0.6], 0.03)
      furnish('timber', f, ...fit, [2, 0.75, 0.95], [-w * 0.26, y, back + d * 0.24], 0.04)
    } else {
      for (const [bx, bz] of [[-w * 0.26, back + d * 0.2], [-w * 0.24, z + d * 0.2]] as const) {
        furnish('timber', f, ...fit, [1.9, 0.3, 2.1], [bx, y + 0.05, bz], 0.05)
        furnish('linen', f, ...fit, [1.8, 0.3, 2], [bx, y + 0.35, bz], 0.12)
        for (const side of [-1, 1]) furnish('fabric', f, ...fit, [0.7, 0.18, 0.42], [bx + side * 0.42, y + 0.62, bz - 0.72], 0.08)
      }
      furnish('fabric', f, ...fit, [0.9, 0.7, 0.85], [w * 0.2, y, z + d * 0.24], 0.16)
    }
    add('lamp', f, finishing + 0.6, finishing + 0.7, [w * 0.5, 0.05, d * 0.5], [0, y + ROOM - 0.1, z])
    if (f < floors - 1) add('concrete', f + 1, s + 0.86, s + 1, [w + 0.9, SLAB, d + 1.7], [0, y + ROOM, z + 0.4], 0.04)
  }

  const roof = floors + 2
  const top = FLOOR + floors * STOREY - SLAB
  add('concrete', floors, roof, roof + 0.35, [w + 1.3, SLAB, d + 2.1], [0, top, z + 0.45], 0.05)
  const deck = top + SLAB
  for (const side of [-1, 1]) {
    add('wall', floors, roof + 0.35, roof + 0.6, [w, 0.6, 0.18], [0, deck, z + side * (d / 2 - 0.1)])
    add('wall', floors, roof + 0.35, roof + 0.6, [0.18, 0.6, d - 0.38], [side * (w / 2 - 0.1), deck, z])
  }
  add('wall', floors, roof + 0.6, roof + 0.88, [2.6, 2.3, 3.2], [w * 0.28, deck, back + 2.4])
  add('concrete', floors, roof + 0.88, roof + 0.95, [3.1, 0.18, 3.7], [w * 0.28, deck + 2.3, back + 2.4], 0.03)
  for (let k = 0; k < 3; k++) add('frame', floors, finishing + 0.7, finishing + 0.8, [1.5, 0.07, 2.3], [-w * 0.26 + k * 1.62 - 0.8, deck + 0.28, back + 2.6], 0.02)

  // The plot: drive, stepping stones, lawn and a low wall that leaves the house in view.
  const yard = plotD / 2 - front - 0.35
  const drive = Math.min(3.6, plotW * 0.34)
  add('paving', 0, finishing + 0.72, finishing + 0.82, [drive, 0.07, yard], [plotW / 2 - drive / 2 - 0.3, 0, front + 0.35 + yard / 2], 0.02)
  const lawn = plotW - drive - 0.9
  add('lawn', 0, finishing + 0.82, finishing + 0.95, [lawn, 0.12, yard - 0.2], [-plotW / 2 + 0.3 + lawn / 2, 0, front + 0.35 + yard / 2], 0.05)
  for (let k = 0; k < Math.floor(yard / 0.95); k++) add('paving', 0, finishing + 0.9, finishing + 0.96, [1.3, 0.05, 0.6], [-w / 2 + bay / 2, 0.11, front + 0.95 + k * 0.95], 0.02)
  const fence = 0.95
  for (const side of [-1, 1]) add('wall', 0, finishing + 0.72, finishing + 0.86, [0.2, fence, plotD], [side * (plotW / 2 + 0.05), 0, 0])
  add('wall', 0, finishing + 0.72, finishing + 0.86, [plotW, fence, 0.2], [0, 0, -plotD / 2])
  add('wall', 0, finishing + 0.72, finishing + 0.86, [lawn, fence, 0.2], [-plotW / 2 + lawn / 2, 0, plotD / 2])

  const trees = [
    { at: [-plotW / 2 + 1.5, 0.1, plotD / 2 - 1.6] as const, tall: 4.6, wide: 1.45 },
    { at: [-plotW / 2 + lawn - 0.4, 0.1, plotD / 2 - 1.2] as const, tall: 2.7, wide: 0.85 },
  ]
  return { parts, trees, plotW, plotD, w, d, z, floors, height: deck + 2.5, finishing, radius: Math.hypot(plotW, plotD, deck) / 2 }
}
export type HouseModel = ReturnType<typeof buildHouse>
