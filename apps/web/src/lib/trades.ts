import { WORKS, uncovered, type House, type Skill, type Trade } from '@sitecord/shared'
import { AppWindow, Armchair, BrickWall, DraftingCompass, DoorOpen, Droplets, Grid2x2, HardHat, Layers, PaintRoller, Trees, Zap, type LucideIcon } from 'lucide-react'

export const TRADE_ICONS: Record<Trade, LucideIcon> = {
  OVERALL: HardHat, ARCHITECT: DraftingCompass, GREY: BrickWall, PAINT: PaintRoller, CEILING: Layers, PLUMBING: Droplets,
  ELECTRICAL: Zap, WOODWORK: DoorOpen, LANDSCAPE: Trees, FLOORING: Grid2x2, INTERIOR: Armchair, GLAZING: AppWindow,
}

/** Each kind of work has its own page, such as /build/paint. */
export const pageOf = (work: Skill) => work.toLowerCase()
export const workAt = (page?: string): Skill | undefined => WORKS.find((w) => pageOf(w) === page)

/** Work nobody has been hired for, which the owner may look after. */
export const gapsIn = (h: House): Skill[] => uncovered(h.members)
