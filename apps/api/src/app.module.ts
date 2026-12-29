import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from './auth/auth.module.ts'
import { SignedInGuard } from './auth/signed-in.guard.ts'
import { ApiErrorFilter } from './common/api-error.filter.ts'
import { DtoPipe } from './common/validation.ts'
import { typeOrmOptions } from './db/data-source.ts'
import { HouseGuard } from './houses/house.guard.ts'
import { HousesModule } from './houses/houses.module.ts'
import { MoneyModule } from './money/money.module.ts'
import { NotificationsModule } from './notifications/notifications.module.ts'
import { PhotosModule } from './photos/photos.module.ts'
import { RequestsModule } from './requests/requests.module.ts'
import { WorkModule } from './work/work.module.ts'

@Module({
  imports: [TypeOrmModule.forRoot(typeOrmOptions), AuthModule, HousesModule, WorkModule, MoneyModule, RequestsModule, PhotosModule, NotificationsModule],
  providers: [
    { provide: APP_GUARD, useClass: SignedInGuard },
    { provide: APP_GUARD, useClass: HouseGuard },
    { provide: APP_PIPE, useClass: DtoPipe },
    { provide: APP_FILTER, useClass: ApiErrorFilter },
  ],
})
export class AppModule {}
