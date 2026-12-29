import { say, type Msg, type Notification, type Params, type Text } from '@sitecord/shared'
import type { Query } from '../db/index.ts'
import { publish } from './hub.ts'

export const NOTIFICATION_COLUMNS = 'id, house_id AS "houseId", title, body, msg, link, read_at AS "readAt", created_at AS "createdAt"'

export interface Message {
  houseId?: string
  title: Msg
  body?: Text
  link?: string
}

// A live message has to fit in PostgreSQL's 8 kB NOTIFY limit, so long parts are cut.
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)
export function trim(text: Msg): Msg
export function trim(text: Text): Text
export function trim(text: Text): Text {
  if (typeof text === 'string') return cut(text, 400)
  const p: Params = {}
  for (const [k, v] of Object.entries(text.p ?? {})) p[k] = Array.isArray(v) ? v.slice(0, 8).map((x) => cut(x, 80)) : typeof v === 'string' ? cut(v, 200) : v
  return { ...text, p }
}

/** Saves a notification for each person and pushes it to their open apps. Call inside the change's transaction. */
export async function notify(q: Query, userIds: string[], m: Message): Promise<void> {
  const title = trim(m.title)
  const body = m.body ? trim(m.body) : null
  for (const userId of new Set(userIds)) {
    const [notification] = await q<Notification>(
      `INSERT INTO notifications (user_id, house_id, title, body, link, msg) VALUES ($1, $2, $3, $4, $5, $6::jsonb) RETURNING ${NOTIFICATION_COLUMNS}`,
      [userId, m.houseId ?? null, say('en', title), body && say('en', body), m.link ?? null, JSON.stringify({ title, body })],
    )
    await publish(q, [userId], { type: 'notification', notification: notification! })
  }
}
