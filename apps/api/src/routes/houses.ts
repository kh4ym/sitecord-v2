import { Router, type Request } from 'express'
import { can, type House, type HouseSummary, type Member, type Permission } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { forbidden, notFound } from '../lib/errors.ts'

export const houseRoutes = Router()

const SUMMARY = `SELECT h.id, h.name, h.area, h.city, h.width_ft AS "widthFt", h.depth_ft AS "depthFt", h.floors,
  h.self_managed AS "selfManaged", h.stage_index AS "stageIndex", h.stage_progress AS "stageProgress", m.role
  FROM houses h JOIN house_members m ON m.house_id = h.id AND m.user_id = $1 AND m.removed_at IS NULL
  WHERE h.archived_at IS NULL`

/** The house, if this person belongs to it and their role allows the action. Outsiders get "not found". */
export async function houseFor(req: Request, permission: Permission): Promise<HouseSummary> {
  const user = currentUser(req)
  const id = z.uuid().safeParse(req.params.houseId)
  const [house] = id.success ? await db.q<HouseSummary>(`${SUMMARY} AND h.id = $2`, [user.id, id.data]) : []
  if (!house) throw notFound('House not found')
  if (!can(house.role, permission, house)) throw forbidden()
  return house
}

houseRoutes.get('/', async (req, res) => {
  res.json(await db.q<HouseSummary>(`${SUMMARY} ORDER BY h.created_at DESC`, [currentUser(req).id]))
})

houseRoutes.get('/:houseId', async (req, res) => {
  const house = await houseFor(req, 'viewProgress')
  const members = await db.q<Member>(
    `SELECT u.id, u.name, m.role, m.joined_at AS "joinedAt" FROM house_members m JOIN users u ON u.id = m.user_id
     WHERE m.house_id = $1 AND m.removed_at IS NULL ORDER BY m.role = 'OWNER' DESC, m.joined_at`,
    [house.id],
  )
  res.json({ ...house, members } satisfies House)
})
