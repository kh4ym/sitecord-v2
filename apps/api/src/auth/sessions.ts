import './sessions.service.ts'
import { createHash } from 'node:crypto'
import type { Request, RequestHandler } from 'express'
import type { User } from '@sitecord/shared'
import { config } from '../config.ts'
import { db } from '../db/index.ts'
import { unauthorized } from '../lib/errors.ts'

// The __Host- prefix makes browsers insist on HTTPS and this exact host.
const COOKIE = config.production ? '__Host-sitecord' : 'sitecord'
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

function readToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=')
    if (name === COOKIE && value) return value
  }
  return null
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
