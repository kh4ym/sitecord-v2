import { Injectable, SetMetadata, createParamDecorator, type CanActivate, type ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { HouseSummary, Permission } from '@sitecord/shared'
import { isUUID } from 'class-validator'
import type { Request } from 'express'
import { notFound } from '../lib/errors.ts'
import { HouseAccess } from './house-access.service.ts'

declare global {
  namespace Express {
    interface Request {
      house?: HouseSummary
    }
  }
}

const ALLOW = 'allow'
/** What someone's role in the house must let them do before they can use this route. */
export const Allow = (permission: Permission) => SetMetadata(ALLOW, permission)
/** For the few routes that settle for themselves who may use them. */
export const ChecksItself = () => SetMetadata(ALLOW, 'checks itself')

/** The house in the address, already checked by the guard. */
export const CurrentHouse = createParamDecorator((_: unknown, ctx: ExecutionContext): HouseSummary => ctx.switchToHttp().getRequest<Request>().house!)

/** Guards every route with a house in its address: 404 for outsiders, 403 when the role isn't enough. */
@Injectable()
export class HouseGuard implements CanActivate {
  constructor(
    private readonly access: HouseAccess,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>()
    const houseId = req.params.houseId as string | undefined
    if (houseId === undefined) return true
    const permission = this.reflector.get<Permission | 'checks itself' | undefined>(ALLOW, ctx.getHandler())
    // Forgetting @Allow() closes a route rather than opening it.
    if (!permission) throw new Error(`${ctx.getClass().name}.${ctx.getHandler().name} needs @Allow()`)
    if (permission === 'checks itself') return true
    if (!isUUID(houseId, 'all')) throw notFound()
    req.house = await this.access.check(req.user!.id, houseId, permission)
    return true
  }
}
