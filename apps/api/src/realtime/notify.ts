import type { Notification } from '@sitecord/shared'
import type { Query } from '../db/index.ts'
import { publish } from './hub.ts'

export const NOTIFICATION_COLUMNS = 'id, house_id AS "houseId", title, body, link, read_at AS "readAt", created_at AS "createdAt"'

interface Message {
  houseId?: string
  title: string
  body?: string
  link?: string
}

/** Saves a notification for each person and pushes it to their open apps. Call inside the change's transaction. */
export async function notify(q: Query, userIds: string[], m: Message): Promise<void> {
  for (const userId of new Set(userIds)) {
    const [notification] = await q<Notification>(
      `INSERT INTO notifications (user_id, house_id, title, body, link) VALUES ($1, $2, $3, $4, $5) RETURNING ${NOTIFICATION_COLUMNS}`,
      [userId, m.houseId ?? null, m.title.slice(0, 200), m.body?.slice(0, 1000) ?? null, m.link ?? null],
    )
    await publish(q, [userId], { type: 'notification', notification: notification! })
  }
}
