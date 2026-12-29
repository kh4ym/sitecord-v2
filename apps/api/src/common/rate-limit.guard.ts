import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request, Response } from 'express'
import { HttpError } from '../lib/errors.ts'

/** A simple limit held in memory, enough for one server. Counts per address unless given something else to count by. */
export class RateLimit implements CanActivate {
  private readonly hits = new Map<string, { n: number; until: number }>()
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly by: (req: Request) => string = (req) => req.ip ?? '',
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const http = ctx.switchToHttp()
    const now = Date.now()
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.until < now) this.hits.delete(k)
    const key = this.by(http.getRequest<Request>())
    let entry = this.hits.get(key)
    if (!entry || entry.until < now) this.hits.set(key, (entry = { n: 0, until: now + this.windowMs }))
    if (++entry.n > this.max) {
      http.getResponse<Response>().setHeader('Retry-After', Math.ceil((entry.until - now) / 1000))
      throw new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Wait a few minutes and try again.')
    }
    return true
  }
}
