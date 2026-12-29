import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import { CurrentUser } from '../common/current-user.decorator.ts'
import { MarkReadDto } from './mark-read.dto.ts'
import { NotificationsService } from './notifications.service.ts'

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.notifications.list(user.id)
  }

  @Post('read')
  @HttpCode(204)
  async markRead(@CurrentUser() user: User, @Body() { id }: MarkReadDto) {
    await this.notifications.markRead(user.id, id)
  }
}
