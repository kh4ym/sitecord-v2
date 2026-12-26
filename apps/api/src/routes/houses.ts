import { Router, type Request } from 'express'
import {
  can,
  canChangeFloors,
  createHouseSchema,
  defaultHouseName,
  plotProblem,
  updateHouseSchema,
  type ArchivedHouse,
  type House,
  type HouseSummary,
  type Member,
  type Permission,
} from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db, type Query } from '../db/index.ts'
import { HttpError, conflict, forbidden, notFound } from '../lib/errors.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { publish } from '../realtime/hub.ts'
import { notify } from '../realtime/notify.ts'

export const houseRoutes = Router()

// budget_paisa is a bigint, which arrives as text; as a double it stays exact far beyond any budget.
const SUMMARY = `SELECT h.id, h.name, h.area, h.city, h.width_ft AS "widthFt", h.depth_ft AS "depthFt", h.floors,
  h.self_managed AS "selfManaged", h.stage_index AS "stageIndex", h.stage_progress AS "stageProgress",
  h.start_set AS "startSet", h.setup_hidden AS "setupHidden", h.budget_paisa::float8 AS "budgetPaisa",
  CASE WHEN h.site_lat IS NULL THEN NULL ELSE json_build_object('lat', h.site_lat, 'lng', h.site_lng) END AS site, m.role
  FROM houses h JOIN house_members m ON m.house_id = h.id AND m.user_id = $1 AND m.removed_at IS NULL
  WHERE h.archived_at IS NULL`

/** Removes what this person's role may not see. */
const visible = (h: HouseSummary): HouseSummary => (can(h.role, 'viewBudget', h) ? h : { ...h, budgetPaisa: null })

/** The house, if this person belongs to it and their role allows the action. Outsiders get "not found". */
export async function houseFor(req: Request, permission: Permission, q: Query = db.q, lock = false): Promise<HouseSummary> {
  const user = currentUser(req)
  const id = z.uuid().safeParse(req.params.houseId)
  const [house] = id.success ? await q<HouseSummary>(`${SUMMARY} AND h.id = $2${lock ? ' FOR UPDATE OF h' : ''}`, [user.id, id.data]) : []
  if (!house) throw notFound('House not found')
  if (!can(house.role, permission, house)) throw forbidden()
  return visible(house)
}

const membersOf = (q: Query, houseId: string) =>
  q<Member>(
    `SELECT u.id, u.name, m.role, m.joined_at AS "joinedAt" FROM house_members m JOIN users u ON u.id = m.user_id
     WHERE m.house_id = $1 AND m.removed_at IS NULL ORDER BY m.role = 'OWNER' DESC, m.joined_at`,
    [houseId],
  )

async function fullHouse(req: Request): Promise<House> {
  const house = await houseFor(req, 'viewProgress')
  return { ...house, members: await membersOf(db.q, house.id) }
}

houseRoutes.get('/', async (req, res) => {
  const houses = await db.q<HouseSummary>(`${SUMMARY} ORDER BY h.created_at DESC`, [currentUser(req).id])
  res.json(houses.map(visible))
})

houseRoutes.post('/', rateLimit(40, 60 * 60_000), async (req, res) => {
  const user = currentUser(req)
  const h = parse(createHouseSchema, req.body)
  await db.tx(async (q) => {
    // The app chooses the id, so sending the same form twice can't create two houses.
    const [created] = await q(
      `INSERT INTO houses (id, name, area, city, width_ft, depth_ft, floors, self_managed) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL)
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [h.id, h.name || defaultHouseName(h.widthFt, h.depthFt, h.city), h.area, h.city, h.widthFt, h.depthFt, h.floors],
    )
    if (created) {
      await q("INSERT INTO house_members (house_id, user_id, role) VALUES ($1, $2, 'OWNER')", [h.id, user.id])
      await publish(q, [user.id], { type: 'house.changed', houseId: h.id })
    } else if (!(await q("SELECT 1 FROM house_members WHERE house_id = $1 AND user_id = $2 AND role = 'OWNER'", [h.id, user.id])).length) {
      throw conflict('That house could not be created. Reload and try again.')
    }
  })
  res.status(201).json({ id: h.id })
})

houseRoutes.get('/archived', async (req, res) => {
  res.json(
    await db.q<ArchivedHouse>(
      `SELECT h.id, h.name, h.city FROM houses h JOIN house_members m ON m.house_id = h.id AND m.user_id = $1 AND m.role = 'OWNER' AND m.removed_at IS NULL
       WHERE h.archived_at IS NOT NULL ORDER BY h.archived_at DESC`,
      [currentUser(req).id],
    ),
  )
})

houseRoutes.get('/:houseId', async (req, res) => {
  res.json(await fullHouse(req))
})

houseRoutes.patch('/:houseId', async (req, res) => {
  const change = parse(updateHouseSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'manageHouse', q, true)
    const invalid = (field: string, message: string) => new HttpError(400, 'VALIDATION', message, { [field]: message })

    const problem = plotProblem(change.widthFt ?? h.widthFt, change.depthFt ?? h.depthFt)
    if (problem) throw invalid('depthFt', problem)
    const floors = change.floors ?? h.floors
    const stage = change.start?.stageIndex ?? h.stageIndex
    if (!canChangeFloors(h.stageIndex, h.floors, floors)) throw invalid('floors', 'The build has gone too far to change the number of floors')
    if (change.start && h.startSet) throw conflict('The starting point is already recorded. Progress is updated from Build.')
    if (stage > floors + 3) throw invalid('start', 'That stage does not exist for this house')
    const members = await membersOf(q, h.id)
    if (change.selfManaged && members.some((m) => m.role === 'CONTRACTOR')) throw conflict('This house has a contractor. Remove them before running it yourself.')

    const columns: Record<string, unknown> = {
      name: change.name,
      area: change.area,
      city: change.city,
      width_ft: change.widthFt,
      depth_ft: change.depthFt,
      floors: change.floors,
      budget_paisa: change.budgetPaisa,
      self_managed: change.selfManaged,
      setup_hidden: change.setupHidden,
      ...(change.site !== undefined && { site_lat: change.site?.lat ?? null, site_lng: change.site?.lng ?? null }),
      ...(change.start && { stage_index: change.start.stageIndex, stage_progress: change.start.stageProgress, start_set: true }),
    }
    const set = Object.entries(columns).filter(([, value]) => value !== undefined)
    await q(`UPDATE houses SET ${set.map(([name], i) => `${name} = $${i + 2}`).join(', ')} WHERE id = $1`, [h.id, ...set.map(([, value]) => value)])
    await publish(q, members.map((m) => m.id), { type: 'house.changed', houseId: h.id })
  })
  res.json(await fullHouse(req))
})

houseRoutes.post('/:houseId/archive', async (req, res) => {
  const user = currentUser(req)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'manageHouse', q, true)
    await q('UPDATE houses SET archived_at = now() WHERE id = $1', [h.id])
    const others = (await membersOf(q, h.id)).map((m) => m.id).filter((id) => id !== user.id)
    await notify(q, others, { title: `${h.name} was archived`, body: `${user.name} can restore it at any time.` })
    await publish(q, [user.id, ...others], { type: 'house.changed', houseId: h.id })
  })
  res.status(204).end()
})

houseRoutes.post('/:houseId/restore', async (req, res) => {
  const user = currentUser(req)
  const id = z.uuid().safeParse(req.params.houseId)
  if (!id.success) throw notFound('House not found')
  await db.tx(async (q) => {
    const [h] = await q(
      `UPDATE houses h SET archived_at = NULL FROM house_members m
       WHERE h.id = $1 AND h.archived_at IS NOT NULL AND m.house_id = h.id AND m.user_id = $2 AND m.role = 'OWNER' AND m.removed_at IS NULL RETURNING h.name`,
      [id.data, user.id],
    )
    if (!h) throw notFound('House not found')
    const others = (await membersOf(q, id.data)).map((m) => m.id).filter((x) => x !== user.id)
    await notify(q, others, { houseId: id.data, title: `${h.name} is back`, link: `/h/${id.data}` })
    await publish(q, [user.id, ...others], { type: 'house.changed', houseId: id.data })
  })
  res.status(204).end()
})
