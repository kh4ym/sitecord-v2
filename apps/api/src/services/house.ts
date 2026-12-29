import type { Request } from 'express'
import { can, rolesWith, say, type HouseSummary, type Member, type Msg, type Permission, type Text } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db, type Query } from '../db/index.ts'
import { forbidden, notFound } from '../lib/errors.ts'
import { publish } from '../realtime/hub.ts'
import { notify, trim } from '../realtime/notify.ts'

// bigint columns arrive as text; as doubles they stay exact far beyond any house's budget.
export const SUMMARY = `SELECT h.id, h.name, h.area, h.city, h.width_ft AS "widthFt", h.depth_ft AS "depthFt", h.floors,
  h.stage_index AS "stageIndex", h.stage_progress AS "stageProgress", h.percent,
  h.start_set AS "startSet", h.setup_hidden AS "setupHidden", h.for_client AS "forClient", h.skip_inspector AS "skipInspector", h.budget_paisa::float8 AS "budgetPaisa",
  CASE WHEN h.site_lat IS NULL THEN NULL ELSE json_build_object('lat', h.site_lat, 'lng', h.site_lng) END AS site, m.role
  FROM houses h JOIN house_members m ON m.house_id = h.id AND m.user_id = $1 AND m.removed_at IS NULL
  WHERE h.archived_at IS NULL`

/** Removes what this person's role may not see. */
export const visible = (h: HouseSummary): HouseSummary => (can(h.role, 'viewBudget') ? h : { ...h, budgetPaisa: null })

/** An id from the address, or "not found" when it isn't one. */
export function idParam(req: Request, name: string): string {
  const id = z.uuid().safeParse(req.params[name])
  if (!id.success) throw notFound()
  return id.data
}

/** The house, if this person belongs to it and their role allows the action. Outsiders get "not found". */
export async function houseFor(req: Request, permission: Permission, q: Query = db.q, lock = false): Promise<HouseSummary> {
  const [house] = await q<HouseSummary>(`${SUMMARY} AND h.id = $2${lock ? ' FOR UPDATE OF h' : ''}`, [currentUser(req).id, idParam(req, 'houseId')])
  if (!house) throw notFound('House not found')
  if (!can(house.role, permission)) throw forbidden()
  return visible(house)
}

export const membersOf = (q: Query, houseId: string) =>
  q<Member>(
    `SELECT u.id, u.name, m.role, m.joined_at AS "joinedAt" FROM house_members m JOIN users u ON u.id = m.user_id
     WHERE m.house_id = $1 AND m.removed_at IS NULL ORDER BY m.role = 'OWNER' DESC, m.joined_at`,
    [houseId],
  )

export interface Happened {
  houseId: string
  actorId: string
  /** What goes in the permanent history. */
  text: Msg
  money?: boolean
  /** Tells people directly, on top of refreshing everyone's screens. */
  tell?: { who: Permission | string[]; title: Msg; body?: Text; link: string }
}
/** Everything that follows a change: history, live refresh and alerts. Call inside its transaction. */
export async function happened(q: Query, e: Happened): Promise<void> {
  const text = trim(e.text)
  await q('INSERT INTO events (house_id, actor_id, text, about_money, msg) VALUES ($1, $2, $3, $4, $5::jsonb)', [e.houseId, e.actorId, say('en', text), !!e.money, JSON.stringify(text)])
  const members = await membersOf(q, e.houseId)
  if (e.tell) {
    const { who } = e.tell
    // Only people still on the house hear about it, and only those who may see money hear about money.
    const people = members.filter((m) => m.id !== e.actorId && (typeof who === 'string' ? rolesWith(who).includes(m.role) : who.includes(m.id)) && (!e.money || can(m.role, 'viewMoney')))
    await notify(q, people.map((m) => m.id), { houseId: e.houseId, title: e.tell.title, body: e.tell.body, link: `/h/${e.houseId}${e.tell.link}` })
  }
  await publish(q, members.map((m) => m.id), { type: 'house.changed', houseId: e.houseId })
}
