import { Router } from 'express'
import { loginSchema, passwordSchema, registerSchema, type User } from '@sitecord/shared'
import { z } from 'zod'
import { hashPassword, verifyPassword } from '../auth/password.ts'
import { currentUser, endSession, startSession } from '../auth/sessions.ts'
import { config } from '../config.ts'
import { db, type Query } from '../db/index.ts'
import { DEMO_PEOPLE } from '../demo.ts'
import { HttpError, conflict, notFound } from '../lib/errors.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { disconnect } from '../realtime/hub.ts'
import { notify } from '../realtime/notify.ts'

export const authRoutes = Router()
const limit = rateLimit(30, 15 * 60_000)
const decoy = await hashPassword('no account uses this')

function deviceName(agent = ''): string {
  const browser = /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'a browser'
  const system = /iPhone|iPad/.test(agent) ? 'iPhone or iPad' : /Android/.test(agent) ? 'Android' : /Mac OS/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : null
  return system ? `${browser} on ${system}` : browser
}

async function announceSignIn(q: Query, userId: string, agent?: string) {
  const others = await q('SELECT 1 FROM sessions WHERE user_id = $1 AND expires_at > now() LIMIT 1', [userId])
  if (others.length) await notify(q, [userId], { title: { t: 'New sign-in to your account' }, body: { t: 'Signed in with {device}.', p: { device: deviceName(agent) } } })
}

authRoutes.post('/register', limit, async (req, res) => {
  const input = parse(registerSchema, req.body)
  const passwordHash = await hashPassword(input.password)
  const user = await db.tx(async (q) => {
    const [created] = await q<User>('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, name, email, language', [
      input.email,
      input.name,
      passwordHash,
    ])
    if (!created) throw conflict('That email already has an account', { email: 'Already registered. Sign in instead.' })
    await notify(q, [created.id], { title: { t: 'Welcome to SiteCord, {name}', p: { name: created.name.split(' ')[0]! } }, body: { t: 'Updates from your houses will appear here the moment they happen.' } })
    await startSession(q, req, res, created.id)
    return created
  })
  res.status(201).json(user)
})

// Guessing one person's password from many addresses is slowed down too.
const perAccount = rateLimit(20, 15 * 60_000, (req) => String(req.body?.email ?? '').trim().toLowerCase().slice(0, 200))

authRoutes.post('/login', limit, perAccount, async (req, res) => {
  const input = parse(loginSchema, req.body)
  const [found] = await db.q('SELECT id, name, email, language, password_hash FROM users WHERE email = $1', [input.email])
  // Unknown emails take as long as wrong passwords, so timing doesn't reveal who has an account.
  const ok = await verifyPassword(input.password, found?.password_hash ?? decoy)
  if (!found || !ok) throw new HttpError(401, 'BAD_CREDENTIALS', 'That email and password don’t match')
  await db.tx(async (q) => {
    await announceSignIn(q, found.id, req.headers['user-agent'])
    await startSession(q, req, res, found.id)
  })
  res.json({ id: found.id, name: found.name, email: found.email, language: found.language } satisfies User)
})

authRoutes.get('/demo', (_req, res) => {
  res.json(config.demo ? DEMO_PEOPLE.map(({ key, name, blurb }) => ({ key, name, blurb })) : [])
})

authRoutes.post('/demo/:key', limit, async (req, res) => {
  const person = config.demo && DEMO_PEOPLE.find((p) => p.key === req.params.key)
  if (!person) throw notFound()
  const [user] = await db.q<User>('SELECT id, name, email, language FROM users WHERE email = $1', [person.email])
  if (!user) throw notFound('Demo data is not loaded')
  await db.tx(async (q) => {
    await announceSignIn(q, user.id, req.headers['user-agent'])
    await startSession(q, req, res, user.id)
  })
  res.json(user)
})

authRoutes.get('/me', (req, res) => {
  res.json(req.user ?? null)
})

authRoutes.patch('/me', async (req, res) => {
  const { language } = parse(z.object({ language: z.enum(['en', 'ur']) }), req.body)
  await db.q('UPDATE users SET language = $2 WHERE id = $1', [currentUser(req).id, language])
  res.status(204).end()
})

/** A new password signs out every other device, in case someone else knew the old one. */
authRoutes.post('/password', limit, async (req, res) => {
  const user = currentUser(req)
  const input = parse(passwordSchema, req.body)
  const [found] = await db.q('SELECT password_hash FROM users WHERE id = $1', [user.id])
  if (!(await verifyPassword(input.current, found!.password_hash))) throw new HttpError(400, 'VALIDATION', 'Check the highlighted fields', { current: 'That is not your current password' })
  const passwordHash = await hashPassword(input.next)
  const ended = await db.tx(async (q) => {
    await q('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, passwordHash])
    return q<{ token_hash: string }>('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2 RETURNING token_hash', [user.id, req.sessionHash])
  })
  for (const s of ended) disconnect(s.token_hash)
  res.status(204).end()
})

authRoutes.post('/logout', async (req, res) => {
  currentUser(req)
  await endSession(req, res)
  disconnect(req.sessionHash!)
  res.status(204).end()
})
