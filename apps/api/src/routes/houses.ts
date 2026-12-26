import { Router, type Request } from 'express'
import { canChangeFloors, createHouseSchema, defaultHouseName, plotProblem, updateHouseSchema, type ArchivedHouse, type House, type HouseSummary } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { HttpError, conflict, notFound } from '../lib/errors.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { notify } from '../realtime/notify.ts'
import { SUMMARY, happened, houseFor, membersOf, visible } from '../services/house.ts'
import { addTasks, changeFloors, startFrom, syncProgress } from '../services/tasks.ts'

export const houseRoutes = Router()

async function fullHouse(req: Request): Promise<House> {
  const house = await houseFor(req, 'viewHouse')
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
      `INSERT INTO houses (id, name, area, city, width_ft, depth_ft, floors) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [h.id, h.name || defaultHouseName(h.widthFt, h.depthFt, h.city), h.area, h.city, h.widthFt, h.depthFt, h.floors],
    )
    if (created) {
      await q("INSERT INTO house_members (house_id, user_id, role) VALUES ($1, $2, 'OWNER')", [h.id, user.id])
      await addTasks(q, h.id, h.floors)
      await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} added the house', p: { name: user.name } } })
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
  const user = currentUser(req)
  const change = parse(updateHouseSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'manageHouse', q, true)
    const invalid = (field: string, message: string) => new HttpError(400, 'VALIDATION', message, { [field]: message })

    const problem = plotProblem(change.widthFt ?? h.widthFt, change.depthFt ?? h.depthFt)
    if (problem) throw invalid('depthFt', problem)
    const floors = change.floors ?? h.floors
    const stage = change.startStage ?? h.stageIndex
    if (!canChangeFloors(h.stageIndex, h.floors, floors)) throw invalid('floors', 'The build has gone too far to change the number of floors')
    if (change.startStage !== undefined && h.startSet) throw conflict('The starting point is already recorded. Progress is updated from Build.')
    if (stage > floors + 3) throw invalid('startStage', 'That stage does not exist for this house')

    const columns: Record<string, unknown> = {
      name: change.name,
      area: change.area,
      city: change.city,
      width_ft: change.widthFt,
      depth_ft: change.depthFt,
      floors: change.floors,
      budget_paisa: change.budgetPaisa,
      setup_hidden: change.setupHidden,
      ...(change.site !== undefined && { site_lat: change.site?.lat ?? null, site_lng: change.site?.lng ?? null }),
      ...(change.startStage !== undefined && { start_set: true }),
    }
    const set = Object.entries(columns).filter(([, value]) => value !== undefined)
    await q(`UPDATE houses SET ${set.map(([name], i) => `${name} = $${i + 2}`).join(', ')} WHERE id = $1`, [h.id, ...set.map(([, value]) => value)])
    if (floors !== h.floors) {
      if (!(await changeFloors(q, h.id, h.floors, floors))) throw invalid('floors', 'Work has already started on a floor you are removing')
      await syncProgress(q, h.id, floors)
    }
    if (change.startStage !== undefined) await startFrom(q, h.id, floors, change.startStage)
    const budget = change.budgetPaisa !== undefined && change.budgetPaisa !== h.budgetPaisa
    await happened(q, { houseId: h.id, actorId: user.id, money: budget, text: budget ? { t: '{name} set the budget to {#money}', p: { name: user.name, money: change.budgetPaisa! } } : { t: '{name} updated the house details', p: { name: user.name } } })
  })
  res.json(await fullHouse(req))
})

houseRoutes.post('/:houseId/archive', async (req, res) => {
  const user = currentUser(req)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'manageHouse', q, true)
    await q('UPDATE houses SET archived_at = now() WHERE id = $1', [h.id])
    const others = (await membersOf(q, h.id)).map((m) => m.id).filter((id) => id !== user.id)
    await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} archived the house', p: { name: user.name } } })
    await notify(q, others, { title: { t: '{house} was archived', p: { house: h.name } }, body: { t: '{name} can restore it at any time.', p: { name: user.name } } })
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
    await happened(q, { houseId: id.data, actorId: user.id, text: { t: '{name} restored the house', p: { name: user.name } } })
    await notify(q, others, { houseId: id.data, title: { t: '{house} is back', p: { house: h.name } }, link: `/h/${id.data}` })
  })
  res.status(204).end()
})
