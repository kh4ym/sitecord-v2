import express, { Router, type RequestHandler } from 'express'
import { can, checkSchema, stageKeys, taskSchema, updateEditSchema, updateSchema, type Msg, type Task, type Text, type Update, type Work } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db, type Query } from '../db/index.ts'
import { HttpError, conflict, forbidden, notFound } from '../lib/errors.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { happened, houseFor, idParam } from '../services/house.ts'
import { attachPhotos, imageType, photosOf } from '../services/photos.ts'
import { syncProgress } from '../services/tasks.ts'

export const workRoutes = Router({ mergeParams: true })

/** Mistakes can be put right for a day. After that an update is part of the record. */
const CHANGEABLE = "u.created_at > now() - interval '1 day'"

workRoutes.get('/work', async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'viewHouse')
  const tasks = await db.q<Task>(
    `SELECT t.id, t.stage, t.title, t.done_at IS NOT NULL AS done, d.name AS "doneBy", t.done_at AS "doneAt", t.needs_check AS "needsCheck",
       t.passed, t.check_note AS "checkNote", c.name AS "checkedBy"
     FROM tasks t LEFT JOIN users d ON d.id = t.done_by LEFT JOIN users c ON c.id = t.checked_by
     WHERE t.house_id = $1 AND t.removed_at IS NULL ORDER BY array_position($2::text[], t.stage), t.sort`,
    [h.id, stageKeys(h.floors)],
  )
  const updates = await db.q<Update>(
    `SELECT u.id, a.name AS author, u.body, u.workers, u.finished, u.written_at AS "writtenAt", u.created_at AS "createdAt",
       u.edited_at IS NOT NULL AS edited, u.author_id = $2 AND $3 AND ${CHANGEABLE} AS changeable, ${photosOf('u', 'update_id')} AS photos
     FROM updates u JOIN users a ON a.id = u.author_id WHERE u.house_id = $1 ORDER BY u.created_at DESC LIMIT 60`,
    [h.id, user.id, can(h.role, 'doWork')],
  )
  res.json({ tasks, updates } satisfies Work)
})

/** Ticks steps off. Returns the names of those that weren't already done. */
async function finish(q: Query, houseId: string, floors: number, userId: string, ids: string[]): Promise<{ title: string; needs_check: boolean }[]> {
  if (!ids.length) return []
  const done = await q<{ title: string; needs_check: boolean }>(
    `UPDATE tasks SET done_at = now(), done_by = $1, passed = NULL, check_note = NULL, checked_by = NULL
     WHERE house_id = $2 AND id = ANY($3::uuid[]) AND removed_at IS NULL AND done_at IS NULL RETURNING title, needs_check`,
    [userId, houseId, ids],
  )
  await syncProgress(q, houseId, floors)
  return done
}
const checkNeeded = (done: { needs_check: boolean; title: string }[]) => done.filter((t) => t.needs_check).map((t) => t.title)

/** Worth recording only when an update waited for a signal, and never a date that can't be right. */
function waited(writtenAt: string | null): string | null {
  const minutes = writtenAt ? (Date.now() - Date.parse(writtenAt)) / 60_000 : 0
  return minutes > 10 && minutes < 60 * 24 * 60 ? writtenAt : null
}

workRoutes.post('/updates', async (req, res) => {
  const user = currentUser(req)
  const u = parse(updateSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'doWork', q, true)
    const [made] = await q('INSERT INTO updates (id, house_id, author_id, body, workers, written_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING RETURNING id', [u.id, h.id, user.id, u.body, u.workers, waited(u.writtenAt)])
    if (!made) return // the same update, sent again after a lost connection
    await attachPhotos(q, h.id, user.id, u.photoIds, 'update_id', u.id)
    const done = await finish(q, h.id, h.floors, user.id, u.taskIds)
    await q('UPDATE updates SET finished = $2 WHERE id = $1', [u.id, done.map((t) => t.title)])
    const steps = done.map((t) => t.title)
    const summary: Text = steps.length ? { t: 'Finished: {$steps}', p: { steps } } : u.body || { t: 'New photos' }
    const text: Msg = steps.length
      ? { t: '{name} posted an update. Finished: {$steps}', p: { name: user.name, steps } }
      : u.body
        ? { t: '{name} posted an update. {note}', p: { name: user.name, note: u.body } }
        : { t: '{name} posted new photos', p: { name: user.name } }
    await happened(q, { houseId: h.id, actorId: user.id, text, tell: { who: 'viewBudget', title: { t: 'Update from {name}', p: { name: user.name } }, body: summary, link: '/build' } })
    const toCheck = checkNeeded(done)
    if (toCheck.length) await happened(q, { houseId: h.id, actorId: user.id, text: { t: 'Ready to be checked: {$steps}', p: { steps: toCheck } }, tell: { who: 'check', title: { t: 'Ready for you to check' }, body: { t: '{$steps}', p: { steps: toCheck } }, link: '/build' } })
  })
  res.status(201).json({ id: u.id })
})

/** An update this person wrote and may still change, locked until the transaction ends. */
async function ownUpdate(q: Query, houseId: string, userId: string, id: string) {
  const [u] = await q(`SELECT u.id, u.author_id, u.finished, ${CHANGEABLE} AS fresh, EXISTS (SELECT 1 FROM photos p WHERE p.update_id = u.id) AS pictured FROM updates u WHERE u.id = $1 AND u.house_id = $2 FOR UPDATE OF u`, [id, houseId])
  if (!u) throw notFound('Update not found')
  if (u.author_id !== userId) throw forbidden()
  if (!u.fresh) throw conflict('An update can only be changed for a day after it is posted')
  return u
}

workRoutes.patch('/updates/:updateId', async (req, res) => {
  const user = currentUser(req)
  const change = parse(updateEditSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'doWork', q)
    const u = await ownUpdate(q, h.id, user.id, idParam(req, 'updateId'))
    if (!change.body && !u.pictured && !u.finished.length) throw new HttpError(400, 'VALIDATION', 'Check the highlighted fields', { body: 'Add a photo, a note or a finished step' })
    await q('UPDATE updates SET body = $2, workers = $3, edited_at = now() WHERE id = $1', [u.id, change.body, change.workers])
    await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} corrected an update', p: { name: user.name } } })
  })
  res.status(204).end()
})

/** The update and its photos go. Steps it finished stay as they are, and history says it was removed. */
workRoutes.delete('/updates/:updateId', async (req, res) => {
  const user = currentUser(req)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'doWork', q)
    const u = await ownUpdate(q, h.id, user.id, idParam(req, 'updateId'))
    await q('DELETE FROM photos WHERE update_id = $1', [u.id])
    await q('DELETE FROM updates WHERE id = $1', [u.id])
    await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} removed an update', p: { name: user.name } } })
  })
  res.status(204).end()
})

workRoutes.patch('/tasks/:taskId', async (req, res) => {
  const user = currentUser(req)
  const { done } = parse(z.object({ done: z.boolean() }), req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'doWork', q, true)
    const [t] = await q('SELECT title, done_at, passed FROM tasks WHERE id = $1 AND house_id = $2 AND removed_at IS NULL', [idParam(req, 'taskId'), h.id])
    if (!t) throw notFound('Step not found')
    if (!!t.done_at === done) return
    if (done) {
      const toCheck = checkNeeded(await finish(q, h.id, h.floors, user.id, [idParam(req, 'taskId')]))
      const text: Msg = { t: '{name} finished: {$steps}', p: { name: user.name, steps: t.title } }
      await happened(q, { houseId: h.id, actorId: user.id, text, tell: { who: 'viewBudget', title: text, link: '/build' } })
      if (toCheck.length) await happened(q, { houseId: h.id, actorId: user.id, text: { t: 'Ready to be checked: {$steps}', p: { steps: toCheck } }, tell: { who: 'check', title: { t: 'Ready for you to check' }, body: { t: '{$steps}', p: { steps: toCheck } }, link: '/build' } })
      return
    }
    if (t.passed) throw conflict('An inspector has passed this step, so it stays done')
    await q('UPDATE tasks SET done_at = NULL, done_by = NULL WHERE id = $1', [idParam(req, 'taskId')])
    await syncProgress(q, h.id, h.floors)
    const text: Msg = { t: '{name} reopened: {$steps}', p: { name: user.name, steps: t.title } }
    await happened(q, { houseId: h.id, actorId: user.id, text, tell: { who: 'viewBudget', title: text, link: '/build' } })
  })
  res.status(204).end()
})

workRoutes.post('/tasks/:taskId/check', async (req, res) => {
  const user = currentUser(req)
  const c = parse(checkSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'check', q, true)
    const [t] = await q(
      `UPDATE tasks SET passed = $3, check_note = $4, checked_by = $5, done_at = CASE WHEN $3 THEN done_at END
       WHERE id = $1 AND house_id = $2 AND removed_at IS NULL AND done_at IS NOT NULL RETURNING title`,
      [idParam(req, 'taskId'), h.id, c.passed, c.note || null, user.id],
    )
    if (!t) throw conflict('This step is not ready to be checked')
    await syncProgress(q, h.id, h.floors)
    await happened(q, {
      houseId: h.id,
      actorId: user.id,
      text: c.passed ? { t: '{name} checked and passed: {$steps}', p: { name: user.name, steps: t.title } } : { t: '{name} asked for a fix: {$steps}. {note}', p: { name: user.name, steps: t.title, note: c.note } },
      tell: { who: 'doWork', title: { t: c.passed ? 'Passed: {$steps}' : 'Needs fixing: {$steps}', p: { steps: t.title } }, body: c.note || undefined, link: '/build' },
    })
  })
  res.status(204).end()
})

workRoutes.post('/tasks', async (req, res) => {
  const user = currentUser(req)
  const t = parse(taskSchema, req.body)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'manageHouse', q, true)
    if (!stageKeys(h.floors).includes(t.stage)) throw notFound('Stage not found')
    const made = await q('INSERT INTO tasks (id, house_id, stage, title, sort) VALUES ($1, $2, $3, $4, 100) ON CONFLICT (id) DO NOTHING RETURNING id', [t.id, h.id, t.stage, t.title])
    if (!made.length) return
    await syncProgress(q, h.id, h.floors)
    await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} added a step: {$steps}', p: { name: user.name, steps: t.title } } })
  })
  res.status(201).json({ id: t.id })
})

workRoutes.delete('/tasks/:taskId', async (req, res) => {
  const user = currentUser(req)
  await db.tx(async (q) => {
    const h = await houseFor(req, 'manageHouse', q, true)
    const [t] = await q('UPDATE tasks SET removed_at = now() WHERE id = $1 AND house_id = $2 AND removed_at IS NULL RETURNING title', [idParam(req, 'taskId'), h.id])
    if (!t) throw notFound('Step not found')
    await syncProgress(q, h.id, h.floors)
    await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} removed a step: {$steps}', p: { name: user.name, steps: t.title } } })
  })
  res.status(204).end()
})

const MAX_PHOTOS = 5000 // about 2 GB at most for one house

// Who is asking is settled before the photo itself is read.
const signedIn: RequestHandler = (req, _res, next) => {
  currentUser(req)
  next()
}
workRoutes.post('/photos', signedIn, rateLimit(200, 60 * 60_000), express.raw({ type: () => true, limit: '1500kb' }), async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'ask')
  const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
  const mime = imageType(bytes)
  if (!mime) throw new HttpError(400, 'VALIDATION', 'That file is not a photo')
  const [{ n }] = (await db.q('SELECT count(*)::int AS n FROM photos WHERE house_id = $1', [h.id])) as [{ n: number }]
  if (n >= MAX_PHOTOS) throw conflict('This house has reached its limit of 5,000 photos')
  const [p] = await db.q('INSERT INTO photos (house_id, uploaded_by, mime, bytes) VALUES ($1, $2, $3, $4) RETURNING id', [h.id, user.id, mime, bytes])
  res.status(201).json({ id: p!.id })
})

workRoutes.get('/photos/:photoId', async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'viewHouse')
  const [p] = await db.q(
    `SELECT p.mime, p.bytes, p.uploaded_by, p.cost_id IS NOT NULL AS receipt, r.amount_paisa IS NOT NULL AS priced, num_nonnulls(p.update_id, p.cost_id, p.request_id) = 0 AS loose
     FROM photos p LEFT JOIN requests r ON r.id = p.request_id WHERE p.id = $1 AND p.house_id = $2`,
    [idParam(req, 'photoId'), h.id],
  )
  if (!p) throw notFound('Photo not found')
  const mine = p.uploaded_by === user.id
  if ((p.receipt && !can(h.role, 'viewBudget') && !mine) || (p.priced && !can(h.role, 'viewMoney')) || (p.loose && !mine)) throw forbidden()
  res.setHeader('Content-Type', p.mime)
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable')
  res.end(Buffer.from(p.bytes))
})
