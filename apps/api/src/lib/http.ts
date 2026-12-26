import type { Request, RequestHandler } from 'express'
import type { z } from 'zod'
import { config } from '../config.ts'
import { HttpError, forbidden } from './errors.ts'

export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message
  throw new HttpError(400, 'VALIDATION', 'Check the highlighted fields', fields)
}

/** Refuses changes sent from another website using the visitor's cookie. */
export const checkOrigin: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const { origin } = req.headers
  if (!origin) return next()
  const host = URL.canParse(origin) ? new URL(origin).host : null
  if (origin === config.origin || host === req.headers.host) return next()
  throw forbidden('This request came from another site')
}

/** A simple limit held in memory, enough for one server. Counts per address unless given something else to count by. */
export function rateLimit(max: number, windowMs: number, by: (req: Request) => string = (req) => req.ip ?? ''): RequestHandler {
  const hits = new Map<string, { n: number; until: number }>()
  return (req, res, next) => {
    const now = Date.now()
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.until < now) hits.delete(k)
    const key = by(req)
    let entry = hits.get(key)
    if (!entry || entry.until < now) hits.set(key, (entry = { n: 0, until: now + windowMs }))
    if (++entry.n > max) {
      res.setHeader('Retry-After', Math.ceil((entry.until - now) / 1000))
      throw new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Wait a few minutes and try again.')
    }
    next()
  }
}
