import type { EntityManager, EntityTarget, ObjectLiteral, QueryDeepPartialEntity } from 'typeorm'
import type { TypeOrmModuleOptions } from '@nestjs/typeorm'
import { EmailCode } from '../auth/email-code.entity.ts'
import { PasswordReset } from '../auth/password-reset.entity.ts'
import { Session } from '../auth/session.entity.ts'
import { HouseEvent } from '../history/house-event.entity.ts'
import { HouseMember } from '../houses/house-member.entity.ts'
import { House } from '../houses/house.entity.ts'
import { PushDevice } from '../live/push-device.entity.ts'
import { Setting } from '../live/setting.entity.ts'
import { Cost } from '../money/cost.entity.ts'
import { Notification } from '../notifications/notification.entity.ts'
import { Inspector } from '../people/inspector.entity.ts'
import { Invite } from '../people/invite.entity.ts'
import { JoinRequest } from '../people/join-request.entity.ts'
import { Photo } from '../photos/photo.entity.ts'
import { HouseRequest } from '../requests/house-request.entity.ts'
import { RequestMessage } from '../requests/request-message.entity.ts'
import { User } from '../users/user.entity.ts'
import { SiteUpdate } from '../work/site-update.entity.ts'
import { Task } from '../work/task.entity.ts'
import { pool, type Query, type Row } from './index.ts'

/** TypeORM asks for a pool of its own; it gets the one the rest of the app already uses. */
class SharedPool {
  constructor() {
    return pool
  }
}

export const typeOrmOptions: TypeOrmModuleOptions = {
  type: 'postgres',
  driver: { Pool: SharedPool },
  entities: [User, Session, EmailCode, PasswordReset, House, HouseMember, Task, SiteUpdate, Photo, Cost, HouseRequest, RequestMessage, Invite, JoinRequest, Inspector, HouseEvent, Notification, PushDevice, Setting],
  // Tables are only ever changed by the files in db/migrations. Never turn this on: it could drop live data.
  synchronize: false,
  installExtensions: false,
  retryAttempts: 0,
}

/** Plain SQL inside a TypeORM transaction, for the helpers that are still written that way. */
export const sqlIn =
  (manager: EntityManager): Query =>
  async <T extends Row>(sql: string, params?: unknown[]) =>
    (await manager.queryRunner!.query(sql, params as any[], true)).records as T[]

/** Adds a row unless it is already there, so a form sent twice after a lost connection counts once. */
export async function addOnce<T extends ObjectLiteral>(tx: EntityManager, entity: EntityTarget<T>, values: QueryDeepPartialEntity<T>): Promise<boolean> {
  const { raw } = await tx.createQueryBuilder().insert().into(entity).values(values).orIgnore().returning('*').execute()
  return raw.length > 0
}
