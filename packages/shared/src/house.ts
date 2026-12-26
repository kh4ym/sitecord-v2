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
