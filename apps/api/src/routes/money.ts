import { Router } from 'express'
import { can, costSchema, type Cost, type CostCategory, type Money } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { HttpError, conflict, notFound } from '../lib/errors.ts'
import { parse } from '../lib/http.ts'
import { happened, houseFor, idParam } from '../services/house.ts'
import { attachPhotos, photosOf } from '../services/photos.ts'

export const moneyRoutes = Router({ mergeParams: true })

moneyRoutes.get('/money', async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'viewMoney')
  const mineOnly = !can(h.role, 'viewBudget')
  const scope = 'c.house_id = $1 AND ($2::uuid IS NULL OR c.added_by = $2)'
  const args = [h.id, mineOnly ? user.id : null]
  const costs = await db.q<Cost>(
    `SELECT c.id, c.what, c.category, c.amount_paisa::float8 AS "amountPaisa", c.spent_on::text AS "spentOn", c.status, u.name AS "addedBy", ${photosOf('c', 'cost_id')} AS photos
     FROM costs c JOIN users u ON u.id = c.added_by WHERE ${scope} ORDER BY c.status = 'PENDING' DESC, c.spent_on DESC, c.created_at DESC LIMIT 300`,
    args,
  )
  const totals = await db.q<{ category: CostCategory; status: string; paisa: number }>(`SELECT c.category, c.status, sum(c.amount_paisa)::float8 AS paisa FROM costs c WHERE ${scope} GROUP BY 1, 2`, args)
  const sum = (status: string) => totals.filter((t) => t.status === status).reduce((n, t) => n + t.paisa, 0)
  res.json({
    budgetPaisa: h.budgetPaisa,
    approvedPaisa: sum('APPROVED'),
    pendingPaisa: sum('PENDING'),
    byCategory: totals.filter((t) => t.status === 'APPROVED').map(({ category, paisa }) => ({ category, paisa })).sort((a, b) => b.paisa - a.paisa),
    costs,
  } satisfies Money)
})

moneyRoutes.post('/costs', async (req, res) => {
  const user = currentUser(req)
  const c = parse(costSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'addCost', q)
    const owner = can(h.role, 'decide')
    if (!owner && !c.photoIds.length) throw new HttpError(400, 'VALIDATION', 'Add a photo of the receipt', { photoIds: 'Add a photo of the receipt' })
    // The owner's own costs need nobody's approval; everyone else's wait for the owner.
    const [made] = await q(
      `INSERT INTO costs (id, house_id, what, category, amount_paisa, spent_on, status, added_by, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::uuid, CASE WHEN $9 THEN $8::uuid END, CASE WHEN $9 THEN now() END) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [c.id, h.id, c.what, c.category, c.amountPaisa, c.spentOn, owner ? 'APPROVED' : 'PENDING', user.id, owner],
    )
    if (!made) return
    await attachPhotos(q, h.id, user.id, c.photoIds, 'cost_id', c.id)
    await happened(q, {
      houseId: h.id,
      actorId: user.id,
      money: true,
      text: { t: '{name} added a cost: {what}, {#money}', p: { name: user.name, what: c.what, money: c.amountPaisa } },
      // Amounts stay out of alerts, which can show on a locked phone.
      tell: owner ? undefined : { who: 'decide', title: { t: 'A cost needs your approval' }, body: { t: '{what}, from {name}', p: { what: c.what, name: user.name } }, link: '/money' },
    })
  })
  res.status(201).json({ id: c.id })
})

moneyRoutes.post('/costs/:costId/decide', async (req, res) => {
  const user = currentUser(req)
  const { approve } = parse(z.object({ approve: z.boolean() }), req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'decide', q)
    const status = approve ? 'APPROVED' : 'DECLINED'
    const [before] = await q('SELECT status FROM costs WHERE id = $1 AND house_id = $2 FOR UPDATE', [idParam(req, 'costId'), h.id])
    if (!before) throw notFound('Cost not found')
    if (before.status === status) throw conflict('That has already been decided')
    const [c] = await q('UPDATE costs SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1 RETURNING what, amount_paisa::float8 AS paisa, added_by', [idParam(req, 'costId'), status, user.id])
    await happened(q, {
      houseId: h.id,
      actorId: user.id,
      money: true,
      text: { t: approve ? '{name} approved a cost: {what}, {#money}' : '{name} declined a cost: {what}, {#money}', p: { name: user.name, what: c!.what, money: c!.paisa } },
      tell: { who: [c!.added_by], title: { t: approve ? 'Cost approved' : 'Cost declined' }, body: c!.what, link: '/money' },
    })
  })
  res.status(204).end()
})
