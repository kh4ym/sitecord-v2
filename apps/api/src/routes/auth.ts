import { Router } from 'express'
import { loginSchema, registerSchema, type User } from '@sitecord/shared'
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
  if (others.length) await notify(q, [userId], { title: 'New sign-in to your account', body: `Signed in with ${deviceName(agent)}. If this wasn't you, tell us straight away.` })
}

authRoutes.post('/register', limit, async (req, res) => {
  const input = parse(registerSchema, req.body)
  const passwordHash = await hashPassword(input.password)
  const user = await db.tx(async (q) => {
    const [created] = await q<User>('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, name, email', [
      input.email,
      input.name,
      passwordHash,
    ])
    if (!created) throw conflict('That email already has an account', { email: 'Already registered. Sign in instead.' })
    await notify(q, [created.id], { title: `Welcome to SiteCord, ${created.name.split(' ')[0]}`, body: 'Updates from your houses will appear here the moment they happen.' })
    await startSession(q, req, res, created.id)
    return created
  })
  res.status(201).json(user)
})

authRoutes.post('/login', limit, async (req, res) => {
  const input = parse(loginSchema, req.body)
  const [found] = await db.q('SELECT id, name, email, password_hash FROM users WHERE email = $1', [input.email])
  // Unknown emails take as long as wrong passwords, so timing doesn't reveal who has an account.
  const ok = await verifyPassword(input.password, found?.password_hash ?? decoy)
  if (!found || !ok) throw new HttpError(401, 'BAD_CREDENTIALS', 'That email and password don’t match')
  await db.tx(async (q) => {
    await announceSignIn(q, found.id, req.headers['user-agent'])
    await startSession(q, req, res, found.id)
  })
  res.json({ id: found.id, name: found.name, email: found.email } satisfies User)
})

authRoutes.get('/demo', (_req, res) => {
  res.json(config.demo ? DEMO_PEOPLE.map(({ key, name, blurb }) => ({ key, name, blurb })) : [])
})

authRoutes.post('/demo/:key', limit, async (req, res) => {
  const person = config.demo && DEMO_PEOPLE.find((p) => p.key === req.params.key)
  if (!person) throw notFound()
  const [user] = await db.q<User>('SELECT id, name, email FROM users WHERE email = $1', [person.email])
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

authRoutes.post('/logout', async (req, res) => {
  currentUser(req)
  await endSession(req, res)
  disconnect(req.sessionHash!)
  res.status(204).end()
})
