import { Router } from 'express'
import type { Notification, NotificationList } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { parse } from '../lib/http.ts'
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
