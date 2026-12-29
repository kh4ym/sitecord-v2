import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ApiErrorFilter } from './common/api-error.filter.ts'
import { SignedInGuard } from './common/signed-in.guard.ts'
import { validation } from './common/validation.ts'
import { typeOrmOptions } from './db/data-source.ts'
import { NotificationsModule } from './notifications/notifications.module.ts'

@Module({
  imports: [TypeOrmModule.forRoot(typeOrmOptions), NotificationsModule],
  providers: [
    { provide: APP_GUARD, useClass: SignedInGuard },
    { provide: APP_PIPE, useValue: validation },
    { provide: APP_FILTER, useClass: ApiErrorFilter },
  ],
})
export class AppModule {}
