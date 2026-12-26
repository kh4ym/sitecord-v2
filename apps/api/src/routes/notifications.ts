import { Router } from 'express'
import type { Notification, NotificationList } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { isPushService, pushKeys } from '../services/push.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { publish, subscribe } from '../realtime/hub.ts'
import { NOTIFICATION_COLUMNS } from '../realtime/notify.ts'

export const notificationRoutes = Router()

notificationRoutes.get('/stream', (req, res) => {
  subscribe(currentUser(req).id, req.sessionHash!, res)
})

notificationRoutes.get('/notifications', async (req, res) => {
  const { id } = currentUser(req)
  const items = await db.q<Notification>(`SELECT ${NOTIFICATION_COLUMNS} FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [id])
  const [count] = await db.q('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [id])
  res.json({ items, unread: count!.n } satisfies NotificationList)
})

/** Marks one as read, or all of them when no id is given. Other open tabs update too. */
notificationRoutes.post('/notifications/read', async (req, res) => {
  const user = currentUser(req)
  const { id } = parse(z.object({ id: z.uuid().optional() }), req.body ?? {})
  await db.tx(async (q) => {
    await q('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL AND ($2::uuid IS NULL OR id = $2)', [user.id, id ?? null])
    await publish(q, [user.id], { type: 'notifications.read' })
  })
  res.status(204).end()
})

notificationRoutes.get('/push', async (req, res) => {
  currentUser(req)
  res.json({ key: (await pushKeys()).publicKey })
})

/** Sends alerts to this device until it signs out. */
notificationRoutes.put('/push', rateLimit(60, 60 * 60_000), async (req, res) => {
  currentUser(req)
  const base64 = z.string().regex(/^[\w-]{10,200}={0,2}$/)
  const d = parse(z.object({ endpoint: z.string().max(1000).refine(isPushService, 'This browser’s alerts are not supported'), keys: z.object({ p256dh: base64, auth: base64 }) }), req.body)
  await db.q(
    `INSERT INTO push_devices (endpoint, session_hash, p256dh, auth) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET session_hash = $2, p256dh = $3, auth = $4`,
    [d.endpoint, req.sessionHash, d.keys.p256dh, d.keys.auth],
  )
  res.status(204).end()
})

notificationRoutes.delete('/push', async (req, res) => {
  currentUser(req)
  await db.q('DELETE FROM push_devices WHERE session_hash = $1', [req.sessionHash])
  res.status(204).end()
})
