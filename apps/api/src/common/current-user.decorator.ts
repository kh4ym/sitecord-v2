import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import { currentUser } from '../auth/sessions.ts'

/** The signed-in person. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => currentUser(ctx.switchToHttp().getRequest<Request>()))
