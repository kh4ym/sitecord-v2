import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { HistoryModule } from '../history/history.module.ts'
import { NotificationsModule } from '../notifications/notifications.module.ts'
import { HomeService } from './home.service.ts'
import { HouseAccess } from './house-access.service.ts'
import { HouseMember } from './house-member.entity.ts'
import { House } from './house.entity.ts'
import { HousesController } from './houses.controller.ts'
import { HousesService } from './houses.service.ts'
import { StepsService } from './steps.service.ts'

@Module({
  imports: [TypeOrmModule.forFeature([House, HouseMember]), HistoryModule, NotificationsModule],
  controllers: [HousesController],
  providers: [HousesService, HomeService, HouseAccess, StepsService],
  exports: [HouseAccess, StepsService, HistoryModule, NotificationsModule],
})
export class HousesModule {}
