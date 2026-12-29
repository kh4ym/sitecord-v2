import { Injectable } from '@nestjs/common'
import { can, rolesWith, say, type Msg, type Permission, type Text } from '@sitecord/shared'
import type { EntityManager } from 'typeorm'
import { trim } from '../common/words.ts'
import { currentMembers } from '../houses/house-member.entity.ts'
import { LiveService } from '../live/live.service.ts'
import { NotificationsService } from '../notifications/notifications.service.ts'
import { HouseEvent } from './house-event.entity.ts'

export interface Happened {
  houseId: string
  actorId: string
  /** What goes in the permanent history. */
  text: Msg
  money?: boolean
  /** Tells people directly, on top of refreshing everyone's screens. */
  tell?: { who: Permission | string[]; title: Msg; body?: Text; link: string }
}

@Injectable()
export class HistoryService {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly live: LiveService,
  ) {}

  /** Everything that follows a change: history, live refresh and alerts. Always inside the change's own transaction. */
  async record(tx: EntityManager, e: Happened): Promise<void> {
    const msg = trim(e.text)
    await tx.insert(HouseEvent, { houseId: e.houseId, actorId: e.actorId, text: say('en', msg), aboutMoney: !!e.money, msg })
    const members = await currentMembers(tx, e.houseId)
    if (e.tell) {
      const { who } = e.tell
      // Only people still on the house hear about it, and only those who may see money hear about money.
      const people = members.filter((m) => m.userId !== e.actorId && (typeof who === 'string' ? rolesWith(who).includes(m.role) : who.includes(m.userId)) && (!e.money || can(m.role, 'viewMoney')))
      await this.notifications.send(tx, people.map((m) => m.userId), { houseId: e.houseId, title: e.tell.title, body: e.tell.body, link: `/h/${e.houseId}${e.tell.link}` })
    }
    await this.live.publish(tx, members.map((m) => m.userId), { type: 'house.changed', houseId: e.houseId })
  }
}
