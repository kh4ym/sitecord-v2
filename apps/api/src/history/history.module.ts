import { Module } from '@nestjs/common'
import { LiveModule } from '../live/live.module.ts'
import { NotificationsModule } from '../notifications/notifications.module.ts'
import { HistoryService } from './history.service.ts'

@Module({ imports: [LiveModule, NotificationsModule], providers: [HistoryService], exports: [HistoryService] })
export class HistoryModule {}
