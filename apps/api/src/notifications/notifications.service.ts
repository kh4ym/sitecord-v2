import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, Repository, type EntityManager } from 'typeorm'
import { sqlIn } from '../db/data-source.ts'
import { publish } from '../realtime/hub.ts'
import { notify, type Message } from '../realtime/notify.ts'
import { Notification } from './notification.entity.ts'

@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(Notification) private readonly notifications: Repository<Notification>) {}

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
      await publish(sqlIn(tx), [userId], { type: 'notifications.read' })
    })
  }

  /** Saves a notification for each person and sends it to their open apps. Always inside the change's own transaction. */
  async send(tx: EntityManager, userIds: string[], message: Message): Promise<void> {
    await notify(sqlIn(tx), userIds, message)
  }
}
