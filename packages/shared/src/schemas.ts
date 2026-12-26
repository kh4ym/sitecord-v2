import { z } from 'zod'
import { MAX_FLOORS, PLOT_LIMITS, plotProblem } from './house.ts'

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

const houseFields = {
  name: z.string().trim().max(80, 'Use 80 characters or fewer'),
  area: z.string().trim().max(120, 'Use 120 characters or fewer'),
  city: z.string().trim().min(2, 'Enter the city').max(60),
  widthFt: z.int().min(PLOT_LIMITS.width[0]).max(PLOT_LIMITS.width[1]),
  depthFt: z.int().min(PLOT_LIMITS.depth[0]).max(PLOT_LIMITS.depth[1]),
  floors: z.int().min(1).max(MAX_FLOORS),
}

export const createHouseSchema = z
  .object({ ...houseFields, id: z.uuid(), name: houseFields.name.default(''), area: houseFields.area.default('') })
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
    selfManaged: z.boolean(),
    /** Where the build had got to when the house was added. Can be set once. */
    start: z.object({ stageIndex: z.int().min(0), stageProgress: z.int().min(0).max(100) }),
    setupHidden: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change')
export type UpdateHouseInput = z.input<typeof updateHouseSchema>
