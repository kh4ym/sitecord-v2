// A house as a list of simple parts, like a card scale model. Each part has a window in the
// build (in stages: 2.5 = halfway through the ground floor) during which it grows into place.

export type Finish = 'card' | 'slab' | 'column' | 'opening' | 'glass' | 'wood' | 'sheet' | 'lawn' | 'leaf'
export interface Part {
  size: [number, number, number]
  /** Centre on the ground plane, and the height of the part's base. */
  at: [number, number, number]
  start: number
  end: number
  finish: Finish
}

const FT = 0.3048
const STOREY = 3
const SLAB = 0.22
const WALL = 0.24

export interface HouseShape {
  widthFt: number
  depthFt: number
  floors: number
}

export function buildModel({ widthFt, depthFt, floors }: HouseShape) {
  const plotW = widthFt * FT
  const plotD = depthFt * FT
  const w = plotW * 0.82
  const d = plotD * 0.66
  const z = -plotD * 0.1 // sits back on the plot, leaving a front yard
  const parts: Part[] = []
  const add = (finish: Finish, start: number, end: number, size: Part['size'], at: Part['at']) => parts.push({ finish, start, end, size, at })

  add('sheet', 0, 0.6, [plotW * 0.96, 0.03, plotD * 0.96], [0, 0, 0])
  add('slab', 1, 1.9, [w + 0.5, 0.5, d + 0.5], [0, 0, z])

  const cols = Math.max(2, Math.round(w / 4))
  const rows = Math.max(2, Math.round(d / 4.5))
  for (let f = 0; f < floors; f++) {
    const s = 2 + f
    const y = 0.5 + f * (STOREY + SLAB)
    for (let i = 0; i <= cols; i++)
      for (let j = 0; j <= rows; j++) {
        if (i > 0 && i < cols && j > 0 && j < rows) continue
        add('column', s + (i + j) * 0.015, s + 0.3 + (i + j) * 0.01, [0.32, STOREY, 0.32], [-w / 2 + (i * w) / cols, y, z - d / 2 + (j * d) / rows])
      }
    add('card', s + 0.4, s + 0.7, [w, STOREY, WALL], [0, y, z - d / 2])
    add('card', s + 0.45, s + 0.75, [WALL, STOREY, d], [-w / 2, y, z])
    add('card', s + 0.5, s + 0.8, [WALL, STOREY, d], [w / 2, y, z])
    add('card', s + 0.55, s + 0.86, [w, STOREY, WALL], [0, y, z + d / 2])

    const opening = (size: Part['size'], at: Part['at'], finish: Finish = 'glass') => {
      add('opening', s + 0.84, s + 0.86, size, at)
      const pane: Part['size'] = [size[0] + 0.05, size[1] - 0.12, size[2] + 0.05]
      add(finish, floors + 3.5, floors + 3.75, pane, [at[0], at[1] + 0.06, at[2]])
    }
    for (let i = 0; i < cols; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / cols
      if (f === 0 && i === 0) opening([1.2, 2.3, WALL + 0.06], [x, y, z + d / 2], 'wood')
      else opening([Math.min(2, (w / cols) * 0.55), 1.5, WALL + 0.06], [x, y + 0.85, z + d / 2])
    }
    for (let j = 0; j < rows; j++) {
      const pz = z - d / 2 + ((j + 0.5) * d) / rows
      for (const side of [-1, 1]) opening([WALL + 0.06, 1.3, Math.min(1.7, (d / rows) * 0.45)], [(side * w) / 2, y + 0.95, pz])
    }
    if (f < floors - 1) add('slab', s + 0.86, s + 1, [w + 0.5, SLAB, d + 0.9], [0, y + STOREY, z + 0.2])
  }

  const roof = floors + 2
  const top = 0.5 + floors * (STOREY + SLAB) - SLAB
  add('slab', roof, roof + 0.35, [w + 0.6, SLAB, d + 1.1], [0, top, z + 0.25])
  const deck = top + SLAB
  for (const side of [-1, 1]) {
    add('card', roof + 0.35, roof + 0.6, [w + 0.3, 0.9, 0.16], [0, deck, z + side * (d / 2)])
    add('card', roof + 0.35, roof + 0.6, [0.16, 0.9, d], [side * (w / 2 + 0.07), deck, z])
  }
  add('card', roof + 0.6, roof + 0.9, [w * 0.34, 2.4, d * 0.24], [-w * 0.28, deck, z - d * 0.32])
  add('slab', roof + 0.88, roof + 0.95, [w * 0.38, 0.14, d * 0.28], [-w * 0.28, deck + 2.4, z - d * 0.32])
  add('card', roof + 0.93, roof + 1, [1.3, 1.1, 1.3], [w * 0.28, deck, z - d * 0.32])

  const end = floors + 3
  const gate = Math.min(3.4, plotW * 0.36)
  const run = plotW - gate
  for (const side of [-1, 1]) add('card', end + 0.75, end + 0.88, [0.18, 1.6, plotD], [(side * plotW) / 2, 0, 0])
  add('card', end + 0.75, end + 0.88, [plotW, 1.6, 0.18], [0, 0, -plotD / 2])
  add('card', end + 0.75, end + 0.88, [run, 1.6, 0.18], [gate / 2, 0, plotD / 2])
  const yardFront = z + d / 2 + 0.6
  const yard = plotD / 2 - yardFront - 0.3
  if (yard > 1) {
    add('lawn', end + 0.88, end + 0.96, [run - 0.4, 0.08, yard], [gate / 2, 0, yardFront + yard / 2])
    add('wood', end + 0.9, end + 0.95, [0.2, 1.3, 0.2], [plotW / 2 - 1.2, 0.05, plotD / 2 - 1.4])
    add('leaf', end + 0.94, end + 1, [1.7, 1.9, 1.7], [plotW / 2 - 1.2, 1.3, plotD / 2 - 1.4])
  }
  return { parts, height: deck + 2.6, plotW, plotD, body: { w, d, z, storey: STOREY + SLAB, base: 0.5 }, stages: floors + 4 }
}
