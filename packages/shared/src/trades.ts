// The kinds of work on a house, and who does each. A contractor has one trade; an overall contractor covers all of them, or a chosen few.
import type { Role } from './roles.ts'
import { ROLE_LABELS } from './roles.ts'

export const TRADES = ['OVERALL', 'ARCHITECT', 'GREY', 'PAINT', 'CEILING', 'PLUMBING', 'ELECTRICAL', 'WOODWORK', 'LANDSCAPE', 'FLOORING', 'INTERIOR', 'GLAZING'] as const
export type Trade = (typeof TRADES)[number]
/** Everything a step can belong to. The overall contractor oversees these rather than being one of them. */
export type Skill = Exclude<Trade, 'OVERALL'>
export const WORKS = TRADES.filter((t): t is Skill => t !== 'OVERALL')

/** What the person is called. */
export const TRADE_LABELS: Record<Trade, string> = {
  OVERALL: 'Overall contractor',
  ARCHITECT: 'Architect',
  GREY: 'Grey structure contractor',
  PAINT: 'Painter',
  CEILING: 'False ceiling contractor',
  PLUMBING: 'Plumber',
  ELECTRICAL: 'Electrician',
  WOODWORK: 'Woodwork contractor',
  LANDSCAPE: 'Garden contractor',
  FLOORING: 'Flooring contractor',
  INTERIOR: 'Interior designer',
  GLAZING: 'Glass and windows contractor',
}
/** What the work is called. */
export const WORK_LABELS: Record<Skill, string> = {
  ARCHITECT: 'Plans and drawings',
  GREY: 'Grey structure',
  PAINT: 'Paint',
  CEILING: 'False ceiling',
  PLUMBING: 'Plumbing',
  ELECTRICAL: 'Wiring and lights',
  WOODWORK: 'Woodwork',
  LANDSCAPE: 'Garden',
  FLOORING: 'Floors and tiles',
  INTERIOR: 'Interior design',
  GLAZING: 'Glass and windows',
}

export interface Doing {
  role: Role
  /** Only contractors have one. */
  trade: Trade | null
  /** The work an overall contractor was given. Null means all of it. */
  scopes: Skill[] | null
}

/** "Painter" rather than "Contractor", where there is a trade. */
export const titleOf = ({ role, trade }: Pick<Doing, 'role' | 'trade'>): string => (trade ? TRADE_LABELS[trade] : ROLE_LABELS[role])

/** The work a contractor was hired for. */
export const hiredFor = ({ role, trade, scopes }: Doing): readonly Skill[] => (role !== 'CONTRACTOR' || !trade ? [] : trade === 'OVERALL' ? (scopes ?? WORKS) : [trade])

/** Work no contractor here was hired for. */
export const uncovered = (members: Doing[]): Skill[] => {
  const taken = new Set(members.flatMap(hiredFor))
  return WORKS.filter((w) => !taken.has(w))
}

/** The work someone may report: post updates about, and tick off. */
export function reports(who: Doing, house: { selfRun: boolean; forClient: boolean }, members: Doing[]): readonly Skill[] {
  if (who.role === 'CONTRACTOR') return hiredFor(who)
  if (who.role === 'INSPECTOR') return []
  if (who.role !== 'OWNER') return WORKS // Family nearby and site supervisors see the whole site.
  if (house.forClient) return WORKS // Set up by a contractor for a client.
  return house.selfRun ? uncovered(members) : []
}

/** Someone hired for one kind of work, who sees only that. */
export const isSpecialist = ({ trade }: { trade: Trade | null }) => trade !== null && trade !== 'OVERALL'

/** Tidies what was chosen: only contractors have a trade, and choosing everything is the same as not choosing. */
export function workOf({ role, trade, scopes }: { role: Role; trade?: Trade | null; scopes?: Skill[] | null }): Pick<Doing, 'trade' | 'scopes'> {
  if (role !== 'CONTRACTOR') return { trade: null, scopes: null }
  const chosen = WORKS.filter((w) => scopes?.includes(w))
  return { trade: trade ?? 'OVERALL', scopes: (trade ?? 'OVERALL') === 'OVERALL' && chosen.length > 0 && chosen.length < WORKS.length ? chosen : null }
}
