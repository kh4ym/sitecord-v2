import { Router } from 'express'
import { can, requestSchema, type HouseSummary, type RequestDetail, type RequestSummary } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db, type Query } from '../db/index.ts'
import { conflict, forbidden, notFound } from '../lib/errors.ts'
import { parse } from '../lib/http.ts'
import { happened, houseFor, idParam, membersOf } from '../services/house.ts'
import { attachPhotos, photosOf } from '../services/photos.ts'

export const requestRoutes = Router({ mergeParams: true })

const LIST = `SELECT r.id, r.kind, r.title, r.amount_paisa::float8 AS "amountPaisa", r.status, a.name AS author, r.author_id = $2 AS mine,
  (SELECT count(*)::int FROM request_messages m WHERE m.request_id = r.id) AS replies, r.created_at AS "createdAt"`
/** Requests that mention money are hidden from people who may not see money. */
const SCOPE = 'FROM requests r JOIN users a ON a.id = r.author_id WHERE r.house_id = $1 AND ($3 OR r.amount_paisa IS NULL)'
const scopeArgs = (h: HouseSummary, userId: string) => [h.id, userId, can(h.role, 'viewMoney')]

async function find(q: Query, h: HouseSummary, id: string) {
  const [r] = await q('SELECT id, kind, title, status, author_id, amount_paisa FROM requests WHERE id = $1 AND house_id = $2 FOR UPDATE', [id, h.id])
  if (!r || (r.amount_paisa !== null && !can(h.role, 'viewMoney'))) throw notFound('Request not found')
  return r
}

requestRoutes.get('/requests', async (req, res) => {
  const h = await houseFor(req, 'ask')
  res.json(await db.q<RequestSummary>(`${LIST} ${SCOPE} ORDER BY r.status = 'OPEN' DESC, r.created_at DESC LIMIT 200`, scopeArgs(h, currentUser(req).id)))
})

requestRoutes.get('/requests/:requestId', async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'ask')
  const [r] = await db.q<Omit<RequestDetail, 'messages'>>(
    `${LIST}, r.body, (SELECT name FROM users WHERE id = r.decided_by) AS "decidedBy", ${photosOf('r', 'request_id')} AS photos ${SCOPE} AND r.id = $4`,
    [...scopeArgs(h, user.id), idParam(req, 'requestId')],
  )
  if (!r) throw notFound('Request not found')
  const messages = await db.q<RequestDetail['messages'][number]>(
    `SELECT m.id, u.name AS author, m.author_id = $2 AS mine, m.body, m.created_at AS "createdAt" FROM request_messages m JOIN users u ON u.id = m.author_id WHERE m.request_id = $1 ORDER BY m.created_at`,
    [r.id, user.id],
  )
  res.json({ ...r, messages } satisfies RequestDetail)
})

requestRoutes.post('/requests', async (req, res) => {
  const user = currentUser(req)
  const r = parse(requestSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'ask', q)
    if (r.kind === 'APPROVAL' && can(h.role, 'decide')) throw conflict('You already have the final say. Ask a question instead.')
    if (r.amountPaisa !== null && (r.kind !== 'APPROVAL' || !can(h.role, 'viewMoney'))) throw forbidden('You can’t add an amount to this')
    const [made] = await q('INSERT INTO requests (id, house_id, kind, title, body, amount_paisa, author_id) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING RETURNING id', [r.id, h.id, r.kind, r.title, r.body, r.amountPaisa, user.id])
    if (!made) return
    await attachPhotos(q, h.id, user.id, r.photoIds, 'request_id', r.id)
    const asks = ({ QUESTION: '{name} asked', APPROVAL: '{name} needs a yes or no', PROBLEM: '{name} reported a problem' } as const)[r.kind]
    // Approvals go to the owner. Questions and problems go to everyone who might answer.
    const who = r.kind === 'APPROVAL' ? ('decide' as const) : (await membersOf(q, h.id)).map((m) => m.id)
    await happened(q, { houseId: h.id, actorId: user.id, money: r.amountPaisa !== null, text: { t: `${asks}: {title}`, p: { name: user.name, title: r.title } }, tell: { who, title: { t: asks, p: { name: user.name } }, body: r.title, link: `/requests?open=${r.id}` } })
  })
  res.status(201).json({ id: r.id })
})

requestRoutes.post('/requests/:requestId/messages', async (req, res) => {
  const user = currentUser(req)
  const m = parse(z.object({ id: z.uuid(), body: z.string().trim().min(1, 'Write a reply').max(2000) }), req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'ask', q)
    const r = await find(q, h, idParam(req, 'requestId'))
    const made = await q('INSERT INTO request_messages (id, request_id, author_id, body) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING RETURNING id', [m.id, r.id, user.id, m.body])
    if (!made.length) return
    const others = await q('SELECT DISTINCT author_id FROM request_messages WHERE request_id = $1', [r.id])
    const current = new Set((await membersOf(q, h.id)).map((x) => x.id))
    const who = [r.author_id, ...others.map((o) => o.author_id)].filter((id) => current.has(id))
    await happened(q, { houseId: h.id, actorId: user.id, money: r.amount_paisa !== null, text: { t: '{name} replied to: {title}', p: { name: user.name, title: r.title } }, tell: { who, title: { t: '{name} replied', p: { name: user.name } }, body: r.title, link: `/requests?open=${r.id}` } })
  })
  res.status(201).json({ id: m.id })
})

requestRoutes.post('/requests/:requestId/close', async (req, res) => {
  const user = currentUser(req)
  const { approve } = parse(z.object({ approve: z.boolean().optional() }), req.body ?? {})
  await db.tx(async (q) => {
    const h = await houseFor(req, 'ask', q)
    const r = await find(q, h, idParam(req, 'requestId'))
    if (r.status !== 'OPEN') throw conflict('That has already been closed')
    const approval = r.kind === 'APPROVAL'
    if (approval ? !can(h.role, 'decide') : r.author_id !== user.id && !can(h.role, 'decide')) throw forbidden(approval ? 'Only the owner can decide this' : undefined)
    if (approval && approve === undefined) throw conflict('Choose yes or no')
    const status = !approval ? 'DONE' : approve ? 'APPROVED' : 'DECLINED'
    await q('UPDATE requests SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1', [r.id, status, user.id])
    const said = ({ DONE: '{name} closed: {title}', APPROVED: '{name} said yes to: {title}', DECLINED: '{name} said no to: {title}' } as const)[status]
    const stillHere = (await membersOf(q, h.id)).some((m) => m.id === r.author_id)
    await happened(q, { houseId: h.id, actorId: user.id, money: r.amount_paisa !== null, text: { t: said, p: { name: user.name, title: r.title } }, tell: stillHere ? { who: [r.author_id], title: { t: said, p: { name: user.name, title: r.title } }, link: `/requests?open=${r.id}` } : undefined })
  })
  res.status(204).end()
})
