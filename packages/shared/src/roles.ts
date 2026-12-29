// Who may do what. The API enforces this; the web app uses it to decide what to show.

export const ROLES = ['OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR'] as const
export type Role = (typeof ROLES)[number]
export type InvitedRole = Exclude<Role, 'OWNER'>
export const INVITED_ROLES = ['CONTRACTOR', 'SUPERVISOR', 'LOCAL_REP', 'INSPECTOR'] as const satisfies readonly InvitedRole[]

/** What someone can become after handing their house to its real owner. */
export const STAY_AS = ['CONTRACTOR', 'SUPERVISOR', 'LOCAL_REP'] as const satisfies readonly InvitedRole[]
export type StayAs = (typeof STAY_AS)[number]

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner',
  LOCAL_REP: 'Family or friend nearby',
  CONTRACTOR: 'Contractor',
  SUPERVISOR: 'Site supervisor',
  INSPECTOR: 'Inspector',
}
export const ROLE_HINTS: Record<Role, string> = {
  OWNER: 'Sees everything and has the final word on money.',
  CONTRACTOR: 'Posts updates and adds costs for the owner to approve. Never sees the budget.',
  SUPERVISOR: 'Posts updates from the site. Never sees money.',
  LOCAL_REP: 'Someone trusted near the site. Sees everything and can post photos, but cannot approve money.',
  INSPECTOR: 'An independent engineer who checks the work. Never sees money.',
}

const MATRIX = {
  viewHouse: ROLES,
  /** Money at all. A contractor sees only the costs they added. */
  viewMoney: ['OWNER', 'LOCAL_REP', 'CONTRACTOR'],
  /** The budget, and everyone's costs. */
  viewBudget: ['OWNER', 'LOCAL_REP'],
  addCost: ['OWNER', 'LOCAL_REP', 'CONTRACTOR'],
  doWork: ['OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR'],
  ask: ROLES,
  check: ['INSPECTOR'],
  decide: ['OWNER'],
  managePeople: ['OWNER'],
  manageHouse: ['OWNER'],
} as const satisfies Record<string, readonly Role[]>

export type Permission = keyof typeof MATRIX
export const can = (role: Role, permission: Permission): boolean => (MATRIX[permission] as readonly Role[]).includes(role)

/** The same, for one house. An owner only follows the work, unless they run it themselves or set the house up for a client. */
export const mayIn = (h: { role: Role; selfRun: boolean; forClient: boolean }, permission: Permission): boolean =>
  can(h.role, permission) && (permission !== 'doWork' || h.role !== 'OWNER' || h.selfRun || h.forClient)
export const rolesWith = (permission: Permission): readonly Role[] => MATRIX[permission]
