import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { unauthorized } from '../lib/errors.ts'
import { SessionsService } from './sessions.service.ts'
import { PUBLIC } from './signed-in.ts'

/** Guards every route: finds out who is asking, and answers 401 when nobody is signed in. */
@Injectable()
export class SignedInGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>()
    const session = await this.sessions.find(req)
    if (session) {
      const { id, name, email, language } = session.user
      req.user = { id, name, email, language }
      req.sessionHash = session.tokenHash
      return true
    }
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true
    throw unauthorized()
  }
}
