import { createHash, randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { User } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { In, LessThan, MoreThan, Not, Repository, type EntityManager } from 'typeorm'
import { config } from '../config.ts'
import { Session } from './session.entity.ts'

declare global {
  namespace Express {
    interface Request {
      user?: User
      sessionHash?: string
    }
  }
}

// The __Host- prefix makes browsers insist on HTTPS and this exact host.
const COOKIE = config.production ? '__Host-sitecord' : 'sitecord'
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' } as const
const LASTS_MS = config.sessionDays * 86_400_000
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

function readToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=')
    if (name === COOKIE && value) return value
  }
  return null
}

@Injectable()
export class SessionsService {
  constructor(@InjectRepository(Session) private readonly sessions: Repository<Session>) {}

  async find(req: Request): Promise<Session | null> {
    const token = readToken(req)
    return token ? this.sessions.findOne({ where: { tokenHash: hash(token), expiresAt: MoreThan(new Date()) }, relations: { user: true } }) : null
  }

  hasAny(tx: EntityManager, userId: string): Promise<boolean> {
    return tx.existsBy(Session, { userId, expiresAt: MoreThan(new Date()) })
  }

  async start(tx: EntityManager, req: Request, res: Response, userId: string): Promise<void> {
    const token = randomBytes(32).toString('base64url')
    await tx.insert(Session, { tokenHash: hash(token), userId, userAgent: req.headers['user-agent']?.slice(0, 300) ?? null, expiresAt: new Date(Date.now() + LASTS_MS) })
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: LASTS_MS })
  }

  async end(req: Request, res: Response): Promise<void> {
    await this.sessions.delete({ tokenHash: req.sessionHash! })
    res.clearCookie(COOKIE, cookieOptions)
  }

  /** Signs out every device. Returns which sessions ended. */
  endAll(tx: EntityManager, userId: string): Promise<string[]> {
    return this.endOthers(tx, userId, '')
  }

  /** Signs out every other device. Returns which sessions ended. */
  async endOthers(tx: EntityManager, userId: string, keep: string): Promise<string[]> {
    const others = await tx.findBy(Session, { userId, tokenHash: Not(keep) })
    if (others.length) await tx.delete(Session, { tokenHash: In(others.map((s) => s.tokenHash)) })
    return others.map((s) => s.tokenHash)
  }

  async clearEnded(): Promise<void> {
    await this.sessions.delete({ expiresAt: LessThan(new Date()) })
  }
}
