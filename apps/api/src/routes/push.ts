import { Router } from 'express'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { isPushService, pushKeys } from '../services/push.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { subscribe } from '../realtime/hub.ts'

export const pushRoutes = Router()

pushRoutes.get('/stream', (req, res) => {
  subscribe(currentUser(req).id, req.sessionHash!, res)
})

pushRoutes.get('/push', async (req, res) => {
  currentUser(req)
  res.json({ key: (await pushKeys()).publicKey })
})

/** Sends alerts to this device until it signs out. */
pushRoutes.put('/push', rateLimit(60, 60 * 60_000), async (req, res) => {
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

pushRoutes.delete('/push', async (req, res) => {
  currentUser(req)
  await db.q('DELETE FROM push_devices WHERE session_hash = $1', [req.sessionHash])
  res.status(204).end()
})
