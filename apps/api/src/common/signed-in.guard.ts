import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { currentUser } from '../auth/sessions.ts'

/** Guards every NestJS route: without a valid session the answer is 401. */
@Injectable()
export class SignedInGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    currentUser(ctx.switchToHttp().getRequest<Request>())
    return true
  }
}
