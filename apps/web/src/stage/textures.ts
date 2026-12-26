// Surfaces drawn in code, so nothing has to be downloaded.
import { getLang } from '../lib/lang.ts'
import * as THREE from 'three'

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void
export function paint(w: number, h: number, draw: Draw, color = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const texture = new THREE.CanvasTexture(canvas)
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** Repeatable randomness, so everyone sees the same house. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const speckle = (g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, seed: number) => {
  const r = random(seed)
  for (let i = 0; i < n; i++) {
    const v = r() > 0.5 ? 255 : 0
    g.fillStyle = `rgba(${v},${v},${v},${r() * alpha})`
    const s = 1 + r() * 2.5
    g.fillRect(r() * w, r() * h, s, s)
  }
}

export const plasterBump = () => paint(256, 256, (g, w, h) => ((g.fillStyle = '#808080'), g.fillRect(0, 0, w, h), speckle(g, w, h, 9000, 0.22, 3)), false)

function bricks(color: boolean): Draw {
  return (g, w, h) => {
    const r = random(11)
    g.fillStyle = color ? '#b9aea0' : '#303030'
    g.fillRect(0, 0, w, h)
    const rows = 8
    const cols = 4
    for (let y = 0; y < rows; y++)
      for (let x = -1; x < cols; x++) {
        const bw = w / cols
        const bh = h / rows
        const k = r()
        g.fillStyle = color ? `hsl(${14 + k * 8} ${36 + k * 14}% ${43 + r() * 12}%)` : `hsl(0 0% ${62 + k * 24}%)`
        g.fillRect((x + (y % 2) / 2) * bw + 3, y * bh + 3, bw - 6, bh - 6)
      }
    speckle(g, w, h, 5000, 0.14, 5)
  }
}
export const brickColor = () => paint(512, 512, bricks(true))
export const brickBump = () => paint(512, 512, bricks(false), false)

export const timberColor = () =>
  paint(256, 256, (g, w, h) => {
    const r = random(21)
    g.fillStyle = '#8a6243'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 170; i++) {
      const x = r() * w
      g.strokeStyle = `rgba(${r() > 0.5 ? '52,30,16' : '190,142,98'},${r() * 0.3})`
      g.lineWidth = 0.5 + r() * 2.4
      g.beginPath()
      g.moveTo(x, 0)
      g.bezierCurveTo(x + r() * 12 - 6, h / 3, x + r() * 12 - 6, (h * 2) / 3, x, h)
      g.stroke()
    }
  })

const SANS = '"Nunito Variable", "Noto Naskh Arabic Variable", system-ui, sans-serif'
const SERIF = '"Bodoni Moda Variable", Didot, serif'

export const receipt = () =>
  paint(512, 1100, (g, w, h) => {
    g.fillStyle = '#fdfcf8'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#15161a'
    g.textAlign = 'center'
    g.font = `500 64px ${SERIF}`
    g.fillText('Receipt', w / 2, 130)
    g.font = `600 24px ${SANS}`
    g.fillText('Sample house, Lahore', w / 2, 178)
    const line = (y: number) => {
      g.fillStyle = '#c9c5bb'
      for (let x = 48; x < w - 48; x += 14) g.fillRect(x, y, 8, 2)
      g.fillStyle = '#15161a'
    }
    line(222)
    const rows = [['Cement, 120 bags', '1,74,000'], ['Steel, 2.4 tonnes', '6,36,000'], ['Bricks, 18,000', '3,24,000'], ['Sand, 900 cft', '72,000'], ['Transport', '18,500']]
    rows.forEach(([name, price], i) => {
      const y = 290 + i * 62
      g.textAlign = 'left'
      g.font = `600 27px ${SANS}`
      g.fillText(name!, 48, y)
      g.textAlign = 'right'
      g.fillText(price!, w - 48, y)
    })
    line(592)
    g.textAlign = 'left'
    g.font = `800 30px ${SANS}`
    g.fillText('Total', 48, 660)
    g.textAlign = 'right'
    g.font = `300 58px ${SANS}`
    g.fillText('12,24,500', w - 48, 668)
    g.strokeStyle = '#2447f5'
    g.lineWidth = 5
    g.save()
    g.translate(w / 2, 830)
    g.rotate(-0.1)
    g.strokeRect(-130, -44, 260, 88)
    g.fillStyle = '#2447f5'
    g.textAlign = 'center'
    g.font = `900 38px ${SANS}`
    g.fillText('ON RECORD', 0, 14)
    g.restore()
  })

export const cementLabel = () =>
  paint(512, 340, (g, w, h) => {
    g.fillStyle = '#ddd6c8'
    g.fillRect(0, 0, w, h)
    speckle(g, w, h, 5000, 0.08, 8)
    g.fillStyle = '#2447f5'
    g.fillRect(0, 112, w, 116)
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = `900 72px ${SANS}`
    g.fillText('CEMENT', w / 2, 196)
    g.fillStyle = '#33322e'
    g.font = `800 30px ${SANS}`
    g.fillText('50 KG', w / 2, 280)
  })

/** The phone's screen, showing the newest notifications. */
export function drawPhone(g: CanvasRenderingContext2D, w: number, h: number, notes: { title: string; body: string | null }[]) {
  const urdu = getLang() === 'ur'
  const sky = g.createLinearGradient(0, 0, w, h)
  sky.addColorStop(0, '#101b57')
  sky.addColorStop(0.5, '#2447f5')
  sky.addColorStop(1, '#a9b8ff')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 5; i++) {
    g.fillStyle = `rgba(255,255,255,${0.035 + i * 0.012})`
    g.beginPath()
    g.moveTo(0, h * (0.5 + i * 0.1))
    g.bezierCurveTo(w * 0.35, h * (0.32 + i * 0.12), w * 0.6, h * (0.78 + i * 0.05), w, h * (0.42 + i * 0.13))
    g.lineTo(w, h)
    g.lineTo(0, h)
    g.fill()
  }
  g.textAlign = 'center'
  g.fillStyle = '#fff'
  g.font = `200 172px ${SANS}`
  g.fillText(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), w / 2, 330)
  g.font = `600 32px ${SANS}`
  g.fillText(new Date().toLocaleDateString(urdu ? 'ur-PK' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), w / 2, 148)
  const fit = (text: string, max: number) => {
    if (g.measureText(text).width <= max) return text
    while (text && g.measureText(`${text}…`).width > max) text = text.slice(0, -1)
    return `${text.trimEnd()}…`
  }
  notes.slice(0, 4).forEach((n, i) => {
    const y = 460 + i * 172
    g.fillStyle = 'rgba(255,255,255,0.90)'
    g.beginPath()
    g.roundRect(34, y, w - 68, 150, 40)
    g.fill()
    g.save()
    if (urdu) g.translate(w - 194, 0) // the icon leads, so it moves to the right
    g.fillStyle = '#2447f5'
    g.beginPath()
    g.roundRect(60, y + 38, 74, 74, 20)
    g.fill()
    g.strokeStyle = '#fff'
    g.lineWidth = 6
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(76, y + 94)
    g.lineTo(76, y + 72)
    g.lineTo(97, y + 55)
    g.lineTo(118, y + 72)
    g.lineTo(118, y + 94)
    g.closePath()
    g.stroke()
    g.restore()
    g.textAlign = urdu ? 'right' : 'left'
    g.direction = urdu ? 'rtl' : 'ltr'
    const x = urdu ? w - 158 : 158
    g.fillStyle = '#111'
    g.font = `800 31px ${SANS}`
    g.fillText(fit(n.title, w - 230), x, y + (n.body ? 66 : 86))
    if (n.body) {
      g.fillStyle = '#4e4b45'
      g.font = `600 27px ${SANS}`
      g.fillText(fit(n.body, w - 230), x, y + 106)
    }
  })
}
