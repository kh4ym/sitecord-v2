import { createHash, randomBytes } from 'node:crypto'
import type { Request, RequestHandler, Response } from 'express'
import type { User } from '@sitecord/shared'
import { config } from '../config.ts'
import { db, type Query } from '../db/index.ts'
import { unauthorized } from '../lib/errors.ts'

// The __Host- prefix makes browsers insist on HTTPS and this exact host.
const COOKIE = config.production ? '__Host-sitecord' : 'sitecord'
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' } as const
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

declare global {
  namespace Express {
    interface Request {
      user?: User
      sessionHash?: string
    }
  }
}

function readToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=')
    if (name === COOKIE && value) return value
  }
  return null
}

export async function startSession(q: Query, req: Request, res: Response, userId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url')
  await q(`INSERT INTO sessions (token_hash, user_id, user_agent, expires_at) VALUES ($1, $2, $3, now() + make_interval(days => $4))`, [
    hash(token),
    userId,
    req.headers['user-agent']?.slice(0, 300) ?? null,
    config.sessionDays,
  ])
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.sessionDays * 86_400_000 })
}

export async function endSession(req: Request, res: Response): Promise<void> {
  if (req.sessionHash) await db.q('DELETE FROM sessions WHERE token_hash = $1', [req.sessionHash])
  res.clearCookie(COOKIE, cookieOptions)
}

export const loadUser: RequestHandler = async (req, _res, next) => {
  const token = readToken(req)
  if (token) {
    const tokenHash = hash(token)
    const [user] = await db.q<User>(
      'SELECT u.id, u.name, u.email, u.language FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()',
      [tokenHash],
    )
    if (user) {
      req.user = user
      req.sessionHash = tokenHash
    }
  }
  next()
}

export function currentUser(req: Request): User {
  if (!req.user) throw unauthorized()
  return req.user
}
