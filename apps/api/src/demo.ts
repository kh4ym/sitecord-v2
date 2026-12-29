// Fictional people and houses for trying the app. Demo accounts have no usable password.
import { randomBytes } from 'node:crypto'
import type { INestApplicationContext } from '@nestjs/common'
import { say, type Msg, type Role, type Trade } from '@sitecord/shared'
import { DataSource, type EntityManager } from 'typeorm'
import { hashPassword } from './auth/password.ts'
import { sqlIn } from './db/data-source.ts'
import type { Query } from './db/index.ts'
import { StepsService } from './houses/steps.service.ts'

export const DEMO_PEOPLE = [
  { key: 'owner', name: 'Ayesha Khan', email: 'ayesha@sitecord.test', blurb: 'Owner, lives in Dubai' },
  { key: 'contractor', name: 'Imran Ali', email: 'imran@sitecord.test', blurb: 'Overall contractor' },
  { key: 'electrician', name: 'Kashif Raza', email: 'kashif@sitecord.test', blurb: 'Electrician' },
  { key: 'rep', name: 'Bilal Khan', email: 'bilal@sitecord.test', blurb: 'Family, lives nearby' },
  { key: 'inspector', name: 'Sana Malik', email: 'sana@sitecord.test', blurb: 'Independent inspector' },
]

const HOUSES: { row: [string, string, string, number, number, number, number, number, number]; at: [number, number]; team: [string, Role, Trade?][] }[] = [
  {
    row: ['DHA Phase 6 house', 'DHA Phase 6', 'Lahore', 35, 65, 2, 1_79_00_000 * 100, 31.4745, 74.4581],
    at: [3, 0.34],
    team: [['owner', 'OWNER'], ['contractor', 'CONTRACTOR', 'OVERALL'], ['electrician', 'CONTRACTOR', 'ELECTRICAL'], ['rep', 'LOCAL_REP'], ['inspector', 'INSPECTOR']],
  },
  { row: ["Parents' house", 'Gulshan-e-Iqbal', 'Karachi', 30, 60, 1, 55_00_000 * 100, 24.9204, 67.0932], at: [1, 0.6], team: [['owner', 'OWNER']] },
]

export async function seedDemo(app: INestApplicationContext): Promise<void> {
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'))
  await app.get(DataSource).transaction(async (tx) => {
    await seedHouses(tx, app.get(StepsService), passwordHash)
    await seedStory(sqlIn(tx), passwordHash)
  })
}

async function seedHouses(tx: EntityManager, steps: StepsService, passwordHash: string): Promise<void> {
    const q = sqlIn(tx)
    if ((await q('SELECT 1 FROM users WHERE email = $1', [DEMO_PEOPLE[0]!.email])).length) return
    const ids: Record<string, string> = {}
    for (const p of DEMO_PEOPLE) {
      const [u] = await q('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id', [p.email, p.name, passwordHash])
      ids[p.key] = u!.id
    }
    for (const { row, at, team } of HOUSES) {
      const [h] = await q(
        'INSERT INTO houses (name, area, city, width_ft, depth_ft, floors, budget_paisa, site_lat, site_lng, start_set) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true) RETURNING id',
        row,
      )
      for (const [key, role, trade] of team) await q('INSERT INTO house_members (house_id, user_id, role, trade) VALUES ($1, $2, $3, $4)', [h!.id, ids[key], role, trade ?? null])
      await steps.add(tx, h!.id, row[5])
      await steps.startFrom(tx, h!.id, row[5], ...at)
    }
    console.log('demo data loaded')
}

const INSPECTORS = [
  { email: 'sana@sitecord.test', name: 'Sana Malik', city: 'Lahore', years: 11, fee: 15_000, about: 'Structural engineer. Foundations, columns and slabs.' },
  { email: 'hamza@sitecord.test', name: 'Hamza Qureshi', city: 'Lahore', years: 7, fee: 10_000, about: 'House inspections, with a written note the same day.' },
  { email: 'nadia@sitecord.test', name: 'Nadia Shah', city: 'Karachi', years: 14, fee: 18_000, about: 'Structure and waterproofing, including older houses.' },
]

/** A little history for the first sample house, so there is something to look at. */
async function seedStory(q: Query, passwordHash: string): Promise<void> {
  const [house] = await q("SELECT h.id FROM houses h JOIN house_members m ON m.house_id = h.id AND m.role = 'OWNER' JOIN users u ON u.id = m.user_id WHERE u.email = $1 AND h.name LIKE 'DHA%' LIMIT 1", [DEMO_PEOPLE[0]!.email])
  if (!house || (await q('SELECT 1 FROM inspectors LIMIT 1')).length) return
  for (const i of INSPECTORS) {
    await q('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING', [i.email, i.name, passwordHash])
    await q('INSERT INTO inspectors (user_id, city, years, fee_paisa, licence, about) SELECT id, $2, $3, $4, $5, $6 FROM users WHERE email = $1', [i.email, i.city, i.years, i.fee * 100, 'Sample only', i.about])
  }
  const id = async (key: string) => (await q('SELECT id FROM users WHERE email = $1', [DEMO_PEOPLE.find((p) => p.key === key)!.email]))[0]!.id as string
  const [owner, contractor] = [await id('owner'), await id('contractor')]
  const event = (who: string, msg: Msg, days: number, money = false) =>
    q('INSERT INTO events (house_id, actor_id, text, about_money, created_at, msg) VALUES ($1, $2, $3, $4, now() - make_interval(days => $5), $6::jsonb)', [house.id, who, say('en', msg), money, days, JSON.stringify(msg)])

  for (const [body, workers, finished, days] of [
    ['Ground floor slab poured. Keeping it wet for the next week.', 14, ['Floor slab above (lenter)'], 12],
    ['Steel for the first floor columns arrived and is tied.', 8, [], 5],
    ['Columns poured on the first floor.', 11, ['Columns'], 2],
  ] as const) {
    await q('INSERT INTO updates (id, house_id, author_id, body, workers, finished, created_at) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, now() - make_interval(days => $6))', [house.id, contractor, body, workers, finished, days])
    await event(contractor, { t: '{name} posted an update. {note}', p: { name: 'Imran Ali', note: body } }, days)
  }
  await q("UPDATE tasks SET done_by = $2 WHERE house_id = $1 AND stage = 'floor-1' AND done_at IS NOT NULL", [house.id, contractor])
  for (const [what, category, rupees, days, status, by] of [
    ['Contractor, foundation and ground floor', 'CONTRACTOR', 28_00_000, 40, 'APPROVED', owner],
    ['Steel, 9 tonnes', 'MATERIALS', 23_40_000, 30, 'APPROVED', contractor],
    ['Bricks and cement', 'MATERIALS', 14_20_000, 20, 'APPROVED', contractor],
    ['Steel for first floor columns', 'MATERIALS', 6_36_000, 5, 'PENDING', contractor],
  ] as const)
    await q('INSERT INTO costs (id, house_id, what, category, amount_paisa, spent_on, status, added_by) VALUES (gen_random_uuid(), $1, $2, $3, $4, current_date - $5::int, $6, $7)', [house.id, what, category, rupees * 100, days, status, by])
  await event(contractor, { t: '{name} added a cost: {what}, {#money}', p: { name: 'Imran Ali', what: 'Steel for first floor columns', money: 6_36_000 * 100 } }, 5, true)
  await q("INSERT INTO requests (id, house_id, kind, title, body, amount_paisa, author_id) VALUES (gen_random_uuid(), $1, 'APPROVAL', 'Move the kitchen window', 'The neighbour is building close to that side. Moving it to the back wall gives more light.', 45000 * 100, $2)", [house.id, contractor])
  await q("INSERT INTO requests (id, house_id, kind, title, body, author_id) VALUES (gen_random_uuid(), $1, 'QUESTION', 'Which tiles for the porch?', 'The shop needs an answer this week.', $2)", [house.id, contractor])
}
