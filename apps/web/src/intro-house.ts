// The little house of the opening animation, as plain HTML. The build writes it into index.html,
// so it is on screen before any of the app has downloaded. Measured in em; styled and moved by styles.css.
interface Box {
  x: number
  y: number
  w: number
  h: number
}
const ROW = 1.05
const BRICK = 3
const WALL = { x: 1.2, w: 21.6 }

const pieces: string[] = []
const STEP = 22 // milliseconds between one piece and the next
let turn = 0
const add = (kind: string, b: Box, together = false) => {
  const n = (v: number) => +v.toFixed(2)
  pieces.push(`<i class="${kind}" style="left:${n(b.x)}em;top:${n(b.y)}em;width:${n(b.w)}em;height:${n(b.h)}em;--at:${(together ? turn : turn++) * STEP}ms"></i>`)
}

/** Lays four rows of bricks from the bottom up, leaving the openings free. */
function floor(bottom: number, openings: { kind: string; x: number; w: number; from: number; rows: number }[]) {
  for (let row = 0; row < 4; row++) {
    const y = bottom - (row + 1) * ROW
    let x = WALL.x
    const gaps = openings.filter((o) => row >= o.from && row < o.from + o.rows)
    for (const gap of [...gaps, { x: WALL.x + WALL.w, w: 0 }]) {
      let first = row % 2 ? BRICK / 2 : BRICK
      while (gap.x - x > 0.05) {
        // No slivers: what is left over joins the last brick.
        const w = gap.x - x - first < 0.8 ? gap.x - x : first
        add('brick', { x: x + 0.06, y: y + 0.06, w: w - 0.12, h: ROW - 0.12 })
        x += w
        first = BRICK
      }
      x = gap.x + gap.w
    }
  }
  for (const o of openings) add(o.kind, { x: o.x + 0.15, y: bottom - (o.from + o.rows) * ROW + 0.15, w: o.w - 0.3, h: o.rows * ROW - (o.from ? 0.3 : 0.15) }, true)
}

add('slab', { x: 0, y: 15.4, w: 24, h: 0.8 })
floor(15.4, [
  { kind: 'window', x: 3.6, w: 6, from: 1, rows: 2 },
  { kind: 'door', x: 14.4, w: 2.7, from: 0, rows: 3 },
])
add('slab', { x: 0.4, y: 10.5, w: 23.2, h: 0.7 })
floor(10.5, [
  { kind: 'window', x: 3.6, w: 3.6, from: 1, rows: 2 },
  { kind: 'window', x: 11.4, w: 7.8, from: 1, rows: 2 },
])
add('slab', { x: 0.4, y: 5.6, w: 23.2, h: 0.7 })
add('slab', { x: 14.6, y: 3, w: 5, h: 2.6 })
add('slab', { x: 14, y: 2.5, w: 6.2, h: 0.5 })

export const INTRO = `<div id="intro" aria-hidden="true"><div class="cover"></div><div class="tiny-house"><b></b>${pieces.join('')}</div></div>`
