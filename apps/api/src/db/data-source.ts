import type { EntityManager } from 'typeorm'
import type { TypeOrmModuleOptions } from '@nestjs/typeorm'
import { House } from '../houses/house.entity.ts'
import { Notification } from '../notifications/notification.entity.ts'
import { User } from '../users/user.entity.ts'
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
  entities: [User, House, Notification],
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
