// The shape of a house: plot sizes and the stages it is built in.

export const PLOT_PRESETS = {
  MARLA_5: { label: '5 Marla', widthFt: 25, depthFt: 45 },
  MARLA_7: { label: '7 Marla', widthFt: 30, depthFt: 52 },
  MARLA_10: { label: '10 Marla', widthFt: 35, depthFt: 65 },
  KANAL_1: { label: '1 Kanal', widthFt: 50, depthFt: 90 },
  KANAL_2: { label: '2 Kanal', widthFt: 75, depthFt: 120 },
} as const

export const MAX_FLOORS = 5
const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor']

/** Blueprint, foundation, one stage per floor, roof, finishing. */
export function stagesFor(floors: number): string[] {
  return ['Blueprint', 'Foundation', ...FLOOR_NAMES.slice(0, floors), 'Roof', 'Finishing']
}

/** Overall progress, 0 to 100, from the current stage and how far through it the house is. */
export function percentBuilt(floors: number, stageIndex: number, stageProgress: number): number {
  const total = stagesFor(floors).length
  return Math.round(Math.min(100, Math.max(0, ((stageIndex + stageProgress / 100) / total) * 100)))
}

export type PlotPreset = keyof typeof PLOT_PRESETS
export const PLOT_LIMITS = { width: [20, 80], depth: [30, 150] } as const
export const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Sialkot', 'Gujranwala', 'Quetta', 'Hyderabad', 'Bahawalpur']

export function presetFor(widthFt: number, depthFt: number): PlotPreset | null {
  return (Object.keys(PLOT_PRESETS) as PlotPreset[]).find((k) => PLOT_PRESETS[k].widthFt === widthFt && PLOT_PRESETS[k].depthFt === depthFt) ?? null
}

/** "10 Marla", or the measurements when it isn't a standard plot. */
export function plotLabel(widthFt: number, depthFt: number): string {
  const preset = presetFor(widthFt, depthFt)
  return preset ? PLOT_PRESETS[preset].label : `${widthFt} × ${depthFt} ft`
}

/** Why a plot can't be used, or null when it's fine. */
export function plotProblem(widthFt: number, depthFt: number): string | null {
  const ratio = depthFt / widthFt
  return ratio < 0.6 || ratio > 5 ? 'That shape is too long or too wide for a house' : null
}

export const defaultHouseName = (widthFt: number, depthFt: number, city: string) => `${plotLabel(widthFt, depthFt)} house${city.trim() ? `, ${city.trim()}` : ''}`

/** The number of floors can change only while the stage under way means the same thing in both designs. */
export const canChangeFloors = (stageIndex: number, from: number, to: number) => from === to || stageIndex < 2 + Math.min(from, to)
