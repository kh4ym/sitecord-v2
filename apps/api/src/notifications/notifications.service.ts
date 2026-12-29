import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { say, type Msg, type Text } from '@sitecord/shared'
import { IsNull, Repository, type EntityManager } from 'typeorm'
import { trim } from '../common/words.ts'
import { LiveService } from '../live/live.service.ts'
import { Notification } from './notification.entity.ts'

export interface Message {
  houseId?: string
  title: Msg
  body?: Text
  link?: string
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    private readonly live: LiveService,
  ) {}

  async list(userId: string) {
    const items = await this.notifications.find({
      select: { id: true, houseId: true, title: true, body: true, msg: true, link: true, readAt: true, createdAt: true },
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    })
    const unread = await this.notifications.countBy({ userId, readAt: IsNull() })
    return { items, unread }
  }

  /** Marks one as read, or all of them when no id is given. Other open tabs update too. */
  async markRead(userId: string, id?: string): Promise<void> {
    await this.notifications.manager.transaction(async (tx) => {
      await tx.update(Notification, { userId, readAt: IsNull(), ...(id && { id }) }, { readAt: () => 'now()' })
      await this.live.publish(tx, [userId], { type: 'notifications.read' })
    })
  }

  /** Saves a notification for each person and sends it to their open apps. Always inside the change's own transaction. */
  async send(tx: EntityManager, userIds: string[], m: Message): Promise<void> {
    const title = trim(m.title)
    const body = m.body ? trim(m.body) : null
    const shown = { houseId: m.houseId ?? null, title: say('en', title), body: body && say('en', body), msg: { title, body }, link: m.link ?? null }
    for (const userId of new Set(userIds)) {
      const { generatedMaps } = await tx.insert(Notification, { ...shown, userId })
      const { id, createdAt } = generatedMaps[0] as Notification
      await this.live.publish(tx, [userId], { type: 'notification', notification: { ...shown, id, readAt: null, createdAt: createdAt.toISOString() } })
    }
  }
}
