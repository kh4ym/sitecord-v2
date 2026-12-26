// What the 3D world behind the app is showing. Pages set it; the stage flies there.
import { useSyncExternalStore } from 'react'

/** Order matters: the website scrolls through these from first to last. */
export const SCENES = ['house', 'open', 'money', 'alerts', 'people', 'close'] as const
export type Scene = (typeof SCENES)[number]

export interface HouseShape {
  widthFt: number
  depthFt: number
  floors: number
}
export interface Note {
  title: string
  body: string | null
}
export interface StageState {
  /** Position along SCENES. 1.5 is halfway between the second and third. */
  at: number
  shape: HouseShape
  /** How much is built, in stages. 3.45 is 45% through the fourth. */
  built: number
  /** Tint the stage under way in blue. */
  highlight: boolean
  /** Whether the floors lift apart in the "open" scene. */
  lifted: boolean
  hats: string[]
  /** Which hat steps forward, if any. */
  picked: number | null
  notes: Note[]
}

/** Past the last stage of any house: always finished. */
export const MAX_STAGE = 9
export const SAMPLE_HOUSE: HouseShape = { widthFt: 42, depthFt: 65, floors: 2 }
export const HAT = { OWNER: '#2447f5', LOCAL_REP: '#9aacff', CONTRACTOR: '#f3efe6', SUPERVISOR: '#e39a00', INSPECTOR: '#1b1c22' }
export const SAMPLE_NOTES: Note[] = [
  { title: 'Columns passed inspection', body: 'First floor, DHA Phase 6 house' },
  { title: 'Steel delivered', body: '2.4 tonnes, photo attached' },
  { title: 'Payment waiting for you', body: 'Milestone 4, first floor slab' },
]

let state: StageState = {
  at: 0,
  shape: SAMPLE_HOUSE,
  built: SAMPLE_HOUSE.floors + 4,
  highlight: false,
  lifted: true,
  hats: [HAT.CONTRACTOR, HAT.OWNER, HAT.INSPECTOR],
  picked: null,
  notes: SAMPLE_NOTES,
}
const listeners = new Set<() => void>()
export const subscribeStage = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn))
export const getStage = () => state

export function setStage(patch: Partial<StageState>) {
  const changed = (Object.keys(patch) as (keyof StageState)[]).some((k) => JSON.stringify(state[k]) !== JSON.stringify(patch[k]))
  if (!changed) return
  // Unchanged values keep their identity, so models are only rebuilt when they really differ.
  const next = { ...state, ...patch }
  for (const k of ['shape', 'hats', 'notes'] as const) if (JSON.stringify(next[k]) === JSON.stringify(state[k])) (next as any)[k] = state[k]
  state = next
  listeners.forEach((fn) => fn())
}
export const showScene = (scene: Scene, patch: Partial<StageState> = {}) => setStage({ ...patch, at: SCENES.indexOf(scene) })
export const useStage = <T,>(pick: (s: StageState) => T) => useSyncExternalStore(subscribeStage, () => pick(state))
