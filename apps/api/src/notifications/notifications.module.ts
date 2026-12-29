import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { LiveModule } from '../live/live.module.ts'
import { Notification } from './notification.entity.ts'
import { NotificationsController } from './notifications.controller.ts'
import { NotificationsService } from './notifications.service.ts'

@Module({
  imports: [TypeOrmModule.forFeature([Notification]), LiveModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
