import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import type { Request } from 'express'
import { unauthorized } from '../lib/errors.ts'

export const PUBLIC = 'public'
/** Lets anyone use a route, signed in or not. Every other route needs a session. */
export const Public = () => SetMetadata(PUBLIC, true)

/** The signed-in person. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): User => {
  const { user } = ctx.switchToHttp().getRequest<Request>()
  if (!user) throw unauthorized()
  return user
})
