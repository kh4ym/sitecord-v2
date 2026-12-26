// Fictional people and houses for trying the app. Demo accounts have no usable password.
import { randomBytes } from 'node:crypto'
import type { Role } from '@sitecord/shared'
import { hashPassword } from './auth/password.ts'
import { db } from './db/index.ts'

export const DEMO_PEOPLE = [
  { key: 'owner', name: 'Ayesha Khan', email: 'ayesha@sitecord.test', blurb: 'Owner, lives in Dubai' },
  { key: 'contractor', name: 'Imran Ali', email: 'imran@sitecord.test', blurb: 'Contractor' },
  { key: 'rep', name: 'Bilal Khan', email: 'bilal@sitecord.test', blurb: 'Local representative' },
  { key: 'inspector', name: 'Sana Malik', email: 'sana@sitecord.test', blurb: 'Independent inspector' },
]

const HOUSES: { row: unknown[]; team: [string, Role][] }[] = [
  {
    row: ['DHA Phase 6 house', 'DHA Phase 6', 'Lahore', 35, 65, 2, false, 3, 45, 1_79_00_000 * 100, 31.4745, 74.4581],
    team: [['owner', 'OWNER'], ['contractor', 'CONTRACTOR'], ['rep', 'LOCAL_REP'], ['inspector', 'INSPECTOR']],
  },
  { row: ["Parents' house", 'Gulshan-e-Iqbal', 'Karachi', 30, 60, 1, true, 1, 60, 55_00_000 * 100, 24.9204, 67.0932], team: [['owner', 'OWNER']] },
]

export async function seedDemo(): Promise<void> {
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'))
  await db.tx(async (q) => {
    if ((await q('SELECT 1 FROM users WHERE email = $1', [DEMO_PEOPLE[0]!.email])).length) return
    const ids: Record<string, string> = {}
    for (const p of DEMO_PEOPLE) {
      const [u] = await q('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id', [p.email, p.name, passwordHash])
      ids[p.key] = u!.id
    }
    for (const { row, team } of HOUSES) {
      const [h] = await q(
        'INSERT INTO houses (name, area, city, width_ft, depth_ft, floors, self_managed, stage_index, stage_progress, budget_paisa, site_lat, site_lng, start_set) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true) RETURNING id',
        row,
      )
      for (const [key, role] of team) await q('INSERT INTO house_members (house_id, user_id, role) VALUES ($1, $2, $3)', [h!.id, ids[key], role])
    }
    console.log('demo data loaded')
  })
}
