// The steps of building a house in Pakistan, in plain words. Owners can add their own or remove
// what doesn't apply. "check" marks work that gets covered up, so an inspector should see it first.
// These are reminders, not engineering advice: the approved drawings always decide.

import type { Skill } from './trades.ts'

interface Step {
  title: string
  trade?: Skill
  check?: boolean
}
const PLANS: Step[] = [{ title: 'Plot measured and marked' }, { title: 'House plan drawn (naqsha)' }, { title: 'Structure drawings ready' }, { title: 'Plan approved by the authority' }]
const FOUNDATION: Step[] = [{ title: 'Ground dug' }, { title: 'Footings', check: true }, { title: 'Foundation walls' }, { title: 'Plinth beams', check: true }, { title: 'Damp proofing (DPC)' }]
const FLOOR: Step[] = [{ title: 'Columns', check: true }, { title: 'Brick walls' }, { title: 'Water pipes in the walls', check: true, trade: 'PLUMBING' }, { title: 'Wiring in the walls', check: true, trade: 'ELECTRICAL' }]
const SLAB: Step = { title: 'Floor slab above (lenter)', check: true }
const ROOF: Step[] = [{ title: 'Roof slab (lenter)', check: true }, { title: 'Roof waterproofing', check: true }, { title: 'Roof edge walls' }, { title: 'Stair tower (mumty) and water tank' }]
const FINISHING: Step[] = [
  { title: 'Plaster' },
  { title: 'Floors and tiles', trade: 'FLOORING' },
  { title: 'Doors and windows', trade: 'WOODWORK' },
  { title: 'Bathrooms and kitchen', trade: 'PLUMBING' },
  { title: 'Lights and switches', trade: 'ELECTRICAL' },
  { title: 'Paint', trade: 'PAINT' },
  { title: 'Gate, wall and driveway' },
  { title: 'Final check and handover', check: true },
]

/** Added when someone is hired for work this house has no steps for yet, so houses without it aren't left waiting for it. */
const EXTRA: Record<Skill, Step[]> = {
  ARCHITECT: [{ title: 'Site visit by the architect' }],
  GREY: [{ title: 'Structure repairs' }],
  PAINT: [{ title: 'Paint' }],
  CEILING: [{ title: 'Ceiling frame', check: true }, { title: 'Ceiling boards and finish' }],
  PLUMBING: [{ title: 'Bathrooms and kitchen' }],
  ELECTRICAL: [{ title: 'Lights and switches' }],
  WOODWORK: [{ title: 'Door frames' }, { title: 'Doors and cupboards' }],
  LANDSCAPE: [{ title: 'Soil and levels' }, { title: 'Grass, plants and watering' }],
  FLOORING: [{ title: 'Floors and tiles' }],
  INTERIOR: [{ title: 'Interior design agreed' }, { title: 'Furniture and decor' }],
  GLAZING: [{ title: 'Windows measured' }, { title: 'Glass and windows fitted' }],
}
export const extraTasks = (trade: Skill): TaskSeed[] => EXTRA[trade].map((s, i) => ({ stage: 'finishing', trade, title: s.title, needsCheck: !!s.check, sort: 50 + i }))

/** Stable names for each stage, in building order. */
export const stageKeys = (floors: number): string[] => ['plans', 'foundation', ...Array.from({ length: floors }, (_, i) => `floor-${i}`), 'roof', 'finishing']

export interface TaskSeed {
  stage: string
  trade: Skill
  title: string
  needsCheck: boolean
  sort: number
}
export function tasksFor(floors: number): TaskSeed[] {
  return stageKeys(floors).flatMap((stage) => {
    const steps = stage === 'plans' ? PLANS : stage === 'foundation' ? FOUNDATION : stage === 'roof' ? ROOF : stage === 'finishing' ? FINISHING : stage === `floor-${floors - 1}` ? FLOOR : [...FLOOR, SLAB]
    return steps.map((s, sort) => ({ stage, trade: s.trade ?? (stage === 'plans' ? 'ARCHITECT' : 'GREY'), title: s.title, needsCheck: !!s.check, sort }))
  })
}

/** Every stage counts equally, and every step counts equally within its stage. */
export function progressFrom(floors: number, tasks: { stage: string; done: boolean }[]) {
  const parts = stageKeys(floors).map((key) => {
    const mine = tasks.filter((t) => t.stage === key)
    return mine.length ? mine.filter((t) => t.done).length / mine.length : 1
  })
  const next = parts.findIndex((p) => p < 1)
  const stageIndex = next === -1 ? parts.length - 1 : next
  return {
    stageIndex,
    stageProgress: Math.round(parts[stageIndex]! * 100),
    // Only a finished house reads 100%.
    percent: next === -1 ? 100 : Math.min(99, Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100)),
  }
}
