// How much 3D this device can take: a moving scene, one that stands still, or just a picture.
// Decided before any 3D code is downloaded, and again by the scene itself if it turns out slow.
import { useSyncExternalStore } from 'react'

export type Power = 'moving' | 'still' | 'picture'
const KEY = 'slow-3d'
/** A slow day shouldn't count forever, so the device gets another chance after a week. */
const WEEK = 7 * 24 * 60 * 60 * 1000

/** False without 3D support, or when the processor would have to draw everything itself. */
function hasGraphics() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
  } catch {
    return false
  }
}

function remembered(): Power {
  try {
    const { power, since } = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if ((power === 'still' || power === 'picture') && Date.now() - since < WEEK) return power
  } catch {}
  return ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2 ? 'still' : 'moving'
}

let power: Power = hasGraphics() ? remembered() : 'picture'
const listeners = new Set<() => void>()
/** Also swaps frosted glass for plain panels, which are far cheaper to draw. */
const mark = () => power !== 'moving' && (document.documentElement.dataset.calm = '')
mark()

export const getPower = () => power
export const usePower = () => useSyncExternalStore((fn) => (listeners.add(fn), () => void listeners.delete(fn)), getPower)

export function setPower(to: 'still' | 'picture') {
  power = to
  mark()
  try {
    localStorage.setItem(KEY, JSON.stringify({ power, since: Date.now() }))
  } catch {}
  listeners.forEach((fn) => fn())
}
