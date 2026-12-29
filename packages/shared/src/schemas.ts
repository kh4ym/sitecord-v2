import { z } from 'zod'
import { latinDigits } from './i18n.ts'
import { INVITED_ROLES } from './roles.ts'
import { TRADES, WORKS, type Skill } from './trades.ts'
import { MAX_FLOORS, PLOT_LIMITS, englishCity, plotProblem } from './house.ts'

// Zod normally compiles checks with eval, which the site's security policy forbids.
z.config({ jitless: true })

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'))

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(200),
})
export type RegisterInput = z.input<typeof registerSchema>

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) })
export type LoginInput = z.input<typeof loginSchema>

export const codeSchema = z.object({ token: z.string().min(1).max(100), code: z.string().trim().transform(latinDigits).pipe(z.string().length(6, 'Type the 6 numbers from the email')) })
export const forgotSchema = z.object({ email })
export const resetSchema = z.object({ token: z.string().min(1).max(100), password: z.string().min(8, 'Use at least 8 characters').max(200) })

export const passwordSchema = z.object({ current: z.string().min(1, 'Enter your password').max(200), next: z.string().min(8, 'Use at least 8 characters').max(200) })

const houseFields = {
  name: z.string().trim().max(80, 'Use 80 characters or fewer'),
  area: z.string().trim().max(120, 'Use 120 characters or fewer'),
  city: z.string().trim().min(2, 'Enter the city').max(60).transform(englishCity),
  widthFt: z.int().min(PLOT_LIMITS.width[0]).max(PLOT_LIMITS.width[1]),
  depthFt: z.int().min(PLOT_LIMITS.depth[0]).max(PLOT_LIMITS.depth[1]),
  floors: z.int().min(1).max(MAX_FLOORS),
}

export const createHouseSchema = z
  .object({ ...houseFields, id: z.uuid(), name: houseFields.name.default(''), area: houseFields.area.default(''), /** Set up by a contractor, to be handed to its owner. */ forClient: z.boolean().default(false) })
  .superRefine((h, ctx) => {
    const problem = plotProblem(h.widthFt, h.depthFt)
    if (problem) ctx.addIssue({ code: 'custom', path: ['depthFt'], message: problem })
  })
export type CreateHouseInput = z.input<typeof createHouseSchema>

export const MIN_BUDGET = 100_000 * 100
export const MAX_BUDGET = 1_000 * 1e7 * 100

/** Any mix of these can be sent; what is left out stays as it is. */
export const updateHouseSchema = z
  .strictObject({
    ...houseFields,
    name: houseFields.name.min(1, 'Give the house a name'),
    budgetPaisa: z.int().min(MIN_BUDGET, 'Enter at least Rs 1 lakh').max(MAX_BUDGET, 'That is more than SiteCord can track'),
    site: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable(),
    /** How far the build had got before SiteCord. Steps people ticked themselves are never undone by it. */
    startStage: z.int().min(0).max(MAX_FLOORS + 3),
    setupHidden: z.boolean(),
    skipInspector: z.boolean(),
    selfRun: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change')
export type UpdateHouseInput = z.input<typeof updateHouseSchema>

const photoIds = z.array(z.uuid()).max(6, 'Add up to 6 photos').default([])
const amount = z.int().min(100, 'Enter an amount').max(MAX_BUDGET, 'That amount is too large')

export const updateSchema = z
  .object({
    id: z.uuid(),
    body: z.string().trim().max(2000).default(''),
    workers: z.int().min(0).max(500).nullable().default(null),
    photoIds,
    /** Steps finished with this update. */
    taskIds: z.array(z.uuid()).max(60).default([]),
    /** When it was written on the phone. */
    writtenAt: z.iso.datetime().nullable().default(null),
    /** The work it is about. */
    trade: z.enum(WORKS as [Skill, ...Skill[]]).nullable().default(null),
  })
  .refine((u) => u.body || u.photoIds.length || u.taskIds.length, { path: ['body'], message: 'Add a photo, a note or a finished step' })
export type UpdateInput = z.input<typeof updateSchema>
/** Correcting an update: its words, not its photos or steps. */
export const updateEditSchema = z.object({ body: z.string().trim().max(2000), workers: z.int().min(0).max(500).nullable() })

export const taskSchema = z.object({ id: z.uuid(), stage: z.string().max(20), title: z.string().trim().min(2, 'Name the step').max(80), trade: z.enum(WORKS as [Skill, ...Skill[]]).default('GREY') })
export const checkSchema = z
  .object({ passed: z.boolean(), note: z.string().trim().max(1000).default('') })
  .refine((c) => c.passed || c.note, { path: ['note'], message: 'Say what needs fixing' })

export const COST_CATEGORIES = { MATERIALS: 'Materials', LABOUR: 'Labour', CONTRACTOR: 'Contractor', OTHER: 'Other' } as const
export type CostCategory = keyof typeof COST_CATEGORIES
const costFields = {
  what: z.string().trim().min(2, 'Say what it was for').max(120),
  category: z.enum(Object.keys(COST_CATEGORIES) as [CostCategory, ...CostCategory[]]),
  amountPaisa: amount,
  spentOn: z.iso.date('Choose the date'),
}
export const costSchema = z.object({ ...costFields, id: z.uuid(), photoIds, /** The agreed extra this pays for. */ requestId: z.uuid().nullable().default(null) })
export const costEditSchema = z.object(costFields)
export const decideSchema = z.object({
  approve: z.boolean(),
  /** The amount on the screen, so a cost that has just changed can't be approved by mistake. */
  amountPaisa: z.number().optional(),
  note: z.string().trim().max(500, 'Use 500 characters or fewer').default(''),
})
export type CostInput = z.input<typeof costSchema>

export const REQUEST_KINDS = { QUESTION: 'Question', APPROVAL: 'Needs a yes or no', PROBLEM: 'Problem' } as const
export type RequestKind = keyof typeof REQUEST_KINDS
export const requestSchema = z.object({
  id: z.uuid(),
  kind: z.enum(Object.keys(REQUEST_KINDS) as [RequestKind, ...RequestKind[]]),
  title: z.string().trim().min(3, 'Write a short title').max(120),
  body: z.string().trim().max(2000).default(''),
  amountPaisa: amount.nullable().default(null),
  photoIds,
})
export type RequestInput = z.input<typeof requestSchema>

const scopes = z.array(z.enum(WORKS as [Skill, ...Skill[]])).min(1, 'Choose at least one kind of work').max(WORKS.length).nullable().default(null)
export const inviteSchema = z.object({ role: z.enum(['OWNER', ...INVITED_ROLES]), /** For a contractor. */ trade: z.enum(TRADES).nullable().default(null), scopes })
/** What a contractor already on the house does. */
export const doingSchema = z.object({ trade: z.enum(TRADES), scopes })
export const inspectorSchema = z.object({
  city: z.string().trim().min(2, 'Enter your city').max(60).transform(englishCity),
  years: z.int().min(0).max(70),
  feePaisa: amount,
  licence: z.string().trim().min(3, 'Enter your PEC number').max(40),
  about: z.string().trim().max(600).default(''),
  listed: z.boolean(),
})
