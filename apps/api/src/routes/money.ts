import { Router } from 'express'
import { can, costEditSchema, costSchema, decideSchema, type Cost, type CostCategory, type Money } from '@sitecord/shared'
import { currentUser } from '../auth/sessions.ts'
import { db, type Query } from '../db/index.ts'
import { HttpError, conflict, forbidden, notFound } from '../lib/errors.ts'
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
    `SELECT c.id, c.what, c.category, c.amount_paisa::float8 AS "amountPaisa", c.spent_on::text AS "spentOn", c.status, u.name AS "addedBy", c.added_by = $3 AS mine, c.note, ${photosOf('c', 'cost_id')} AS photos
     FROM costs c JOIN users u ON u.id = c.added_by WHERE ${scope} ORDER BY c.status = 'PENDING' DESC, c.spent_on DESC, c.created_at DESC LIMIT 300`,
    [...args, user.id],
  )
  // Saying yes to an extra is a promise, not a payment, so it waits here until its cost is added.
  const extras = await db.q<Money['extras'][number]>(
    `SELECT r.id, r.title, r.amount_paisa::float8 AS "amountPaisa", u.name AS author FROM requests r JOIN users u ON u.id = r.author_id
     WHERE r.house_id = $1 AND r.kind = 'APPROVAL' AND r.status = 'APPROVED' AND r.amount_paisa IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM costs c WHERE c.request_id = r.id AND c.status <> 'DECLINED') ORDER BY r.decided_at DESC LIMIT 100`,
    [h.id],
  )
  const totals = await db.q<{ category: CostCategory; status: string; paisa: number }>(`SELECT c.category, c.status, sum(c.amount_paisa)::float8 AS paisa FROM costs c WHERE ${scope} GROUP BY 1, 2`, args)
  const sum = (status: string) => totals.filter((t) => t.status === status).reduce((n, t) => n + t.paisa, 0)
  res.json({
    budgetPaisa: h.budgetPaisa,
    approvedPaisa: sum('APPROVED'),
    pendingPaisa: sum('PENDING'),
    byCategory: totals.filter((t) => t.status === 'APPROVED').map(({ category, paisa }) => ({ category, paisa })).sort((a, b) => b.paisa - a.paisa),
    extras,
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
    if (c.requestId && !(await q("SELECT 1 FROM requests WHERE id = $1 AND house_id = $2 AND kind = 'APPROVAL' AND status = 'APPROVED'", [c.requestId, h.id])).length) throw notFound('Request not found')
    // The owner's own costs need nobody's approval; everyone else's wait for the owner.
    const [made] = await q(
      `INSERT INTO costs (id, house_id, what, category, amount_paisa, spent_on, status, added_by, decided_by, decided_at, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::uuid, CASE WHEN $9 THEN $8::uuid END, CASE WHEN $9 THEN now() END, $10) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [c.id, h.id, c.what, c.category, c.amountPaisa, c.spentOn, owner ? 'APPROVED' : 'PENDING', user.id, owner, c.requestId],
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

/** A cost on this house, locked until the transaction ends. */
async function costIn(q: Query, houseId: string, id: string) {
  const [c] = await q('SELECT id, what, amount_paisa::float8 AS paisa, status, added_by FROM costs WHERE id = $1 AND house_id = $2 FOR UPDATE', [id, houseId])
  if (!c) throw notFound('Cost not found')
  return c
}

/** Whoever added a cost can correct it until it is approved. A declined one goes back to the owner. Owners can always correct their own. */
moneyRoutes.patch('/costs/:costId', async (req, res) => {
  const user = currentUser(req)
  const change = parse(costEditSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'addCost', q)
    const c = await costIn(q, h.id, idParam(req, 'costId'))
    if (c.added_by !== user.id) throw forbidden()
    const owner = can(h.role, 'decide')
    if (!owner && c.status === 'APPROVED') throw conflict('That has already been decided')
    const again = !owner && c.status === 'DECLINED'
    await q(
      `UPDATE costs SET what = $2, category = $3, amount_paisa = $4, spent_on = $5${again ? ", status = 'PENDING', note = NULL, decided_by = NULL, decided_at = NULL" : ''} WHERE id = $1`,
      [c.id, change.what, change.category, change.amountPaisa, change.spentOn],
    )
    await happened(q, {
      houseId: h.id,
      actorId: user.id,
      money: true,
      text:
        c.paisa === change.amountPaisa
          ? { t: '{name} changed a cost: {what}, {#money}', p: { name: user.name, what: change.what, money: change.amountPaisa } }
          : { t: '{name} changed a cost: {what}, from {#before} to {#money}', p: { name: user.name, what: change.what, before: c.paisa, money: change.amountPaisa } },
      tell: again ? { who: 'decide', title: { t: 'A cost needs your approval' }, body: { t: '{what}, from {name}', p: { what: change.what, name: user.name } }, link: '/money' } : undefined,
    })
  })
  res.status(204).end()
})

/** Taking back a cost that was never approved. History keeps what it was. */
moneyRoutes.delete('/costs/:costId', async (req, res) => {
  const user = currentUser(req)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'addCost', q)
    const c = await costIn(q, h.id, idParam(req, 'costId'))
    if (c.added_by !== user.id) throw forbidden()
    if (c.status === 'APPROVED') throw conflict('That has already been decided')
    await q('DELETE FROM photos WHERE cost_id = $1', [c.id])
    await q('DELETE FROM costs WHERE id = $1', [c.id])
    await happened(q, { houseId: h.id, actorId: user.id, money: true, text: { t: '{name} took back a cost: {what}, {#money}', p: { name: user.name, what: c.what, money: c.paisa } } })
  })
  res.status(204).end()
})

moneyRoutes.post('/costs/:costId/decide', async (req, res) => {
  const user = currentUser(req)
  const { approve, amountPaisa, note } = parse(decideSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'decide', q)
    const c = await costIn(q, h.id, idParam(req, 'costId'))
    const status = approve ? 'APPROVED' : 'DECLINED'
    if (c.status === status) throw conflict('That has already been decided')
    if (amountPaisa !== undefined && amountPaisa !== c.paisa) throw conflict('This cost has just changed. Look at it again.')
    if (!approve && !note && c.added_by !== user.id) throw new HttpError(400, 'VALIDATION', 'Check the highlighted fields', { note: 'Say why, so they can put it right' })
    await q('UPDATE costs SET status = $2, decided_by = $3, decided_at = now(), note = $4 WHERE id = $1', [c.id, status, user.id, approve ? null : note || null])
    const p = { name: user.name, what: c.what, money: c.paisa }
    await happened(q, {
      houseId: h.id,
      actorId: user.id,
      money: true,
      text: approve ? { t: '{name} approved a cost: {what}, {#money}', p } : note ? { t: '{name} declined a cost: {what}, {#money}. {note}', p: { ...p, note } } : { t: '{name} declined a cost: {what}, {#money}', p },
      // The reason may mention an amount, so it is read in the app rather than in the alert.
      tell: { who: [c.added_by], title: { t: approve ? 'Cost approved' : 'Cost declined' }, body: approve || !note ? c.what : { t: '{what}. Open it to see why.', p: { what: c.what } }, link: '/money' },
    })
  })
  res.status(204).end()
})
