import { PLOT_PRESETS, mayIn, presetFor, type House, type HouseSummary } from '@sitecord/shared'
import { t, tw } from './lang.ts'

/** "10 Marla", or the measurements when it isn't a standard plot. */
export function plotText(widthFt: number, depthFt: number): string {
  const preset = presetFor(widthFt, depthFt)
  return preset ? tw(PLOT_PRESETS[preset].label) : t('{w} × {d} ft', { w: widthFt, d: depthFt })
}
/** The name a house gets when the person doesn't choose one. */
export function nameFor(widthFt: number, depthFt: number, city: string): string {
  const plot = plotText(widthFt, depthFt)
  const name = city.trim() ? t('{plot} house, {city}', { plot, city: city.trim() }) : t('{plot} house', { plot })
  return name.replace(/[\u2068\u2069]/g, '') // saved as plain text
}

/** An owner who sees how the work is going, and leaves reporting it to others. */
export const follows = (h: HouseSummary) => h.role === 'OWNER' && !mayIn(h, 'doWork')
/** Whether a contractor is here at all, for any work. */
export const hasContractor = (h: House) => h.members.some((m) => m.role === 'CONTRACTOR')
