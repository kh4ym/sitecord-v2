// Who may do what. The API enforces this; the web app uses it to decide what to show.

export const ROLES = ['OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner',
  LOCAL_REP: 'Local representative',
  CONTRACTOR: 'Contractor',
  SUPERVISOR: 'Site supervisor',
  INSPECTOR: 'Inspector',
}

const TEAM: Role[] = ['OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR']

const MATRIX = {
  viewProgress: ROLES,
  viewMoney: ['OWNER', 'LOCAL_REP', 'CONTRACTOR'],
  viewBudget: ['OWNER', 'LOCAL_REP'],
  viewReports: TEAM,
  viewRequests: ROLES,
  viewHistory: ['OWNER', 'LOCAL_REP'],
  managePeople: ['OWNER'],
  manageHouse: ['OWNER'],
  updateProgress: ['CONTRACTOR', 'SUPERVISOR'],
  submitReport: ['CONTRACTOR', 'SUPERVISOR'],
  addPurchase: ['OWNER', 'CONTRACTOR', 'SUPERVISOR'],
  makeRequest: TEAM,
  decide: ['OWNER'],
  bookInspection: ['OWNER', 'LOCAL_REP'],
  recordInspection: ['INSPECTOR'],
} as const satisfies Record<string, readonly Role[]>

export type Permission = keyof typeof MATRIX

/** An owner who runs the site alone also does the site team's jobs. */
const SELF_MANAGED_OWNER: Permission[] = ['updateProgress', 'submitReport']

export function can(role: Role, permission: Permission, opts: { selfManaged?: boolean | null } = {}): boolean {
  if ((MATRIX[permission] as readonly Role[]).includes(role)) return true
  return role === 'OWNER' && !!opts.selfManaged && SELF_MANAGED_OWNER.includes(permission)
}
