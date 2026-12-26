import { Router } from 'express'
import { can, type HomeFeed } from '@sitecord/shared'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { houseFor } from '../services/house.ts'

export const homeRoutes = Router({ mergeParams: true })

/** What needs this person, then what happened lately. */
homeRoutes.get('/home', async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'viewHouse')
  const waiting: HomeFeed['waiting'] = []
  const add = (rows: { id: string; title: string; detail: string }[], link: (id: string) => string) =>
    waiting.push(...rows.map((r) => ({ key: r.id, title: r.title, detail: r.detail, link: link(r.id) })))

  if (can(h.role, 'decide')) {
    add(await db.q("SELECT j.id, u.name || ' wants to join' AS title, 'Say yes or no' AS detail FROM joins j JOIN users u ON u.id = j.user_id WHERE j.house_id = $1 AND j.status = 'PENDING' AND j.awaiting = 'OWNER'", [h.id]), () => 'people')
    add(await db.q("SELECT c.id, c.what AS title, 'Cost to approve, from ' || u.name AS detail FROM costs c JOIN users u ON u.id = c.added_by WHERE c.house_id = $1 AND c.status = 'PENDING' ORDER BY c.created_at", [h.id]), () => 'money')
    add(await db.q("SELECT r.id, r.title, u.name || ' needs a yes or no' AS detail FROM requests r JOIN users u ON u.id = r.author_id WHERE r.house_id = $1 AND r.status = 'OPEN' AND r.kind = 'APPROVAL' ORDER BY r.created_at", [h.id]), (id) => `requests?open=${id}`)
  }
  if (can(h.role, 'check')) add(await db.q("SELECT id, title, 'Ready for you to check' AS detail FROM tasks WHERE house_id = $1 AND removed_at IS NULL AND needs_check AND done_at IS NOT NULL AND done_by IS NOT NULL AND passed IS NULL ORDER BY done_at", [h.id]), () => 'build')
  if (can(h.role, 'doWork')) add(await db.q("SELECT id, title, 'Needs fixing: ' || check_note AS detail FROM tasks WHERE house_id = $1 AND removed_at IS NULL AND passed = false AND done_at IS NULL", [h.id]), () => 'build')
  add(
    await db.q(
      `SELECT r.id, r.title, CASE r.kind WHEN 'PROBLEM' THEN 'Problem from ' ELSE 'Question from ' END || u.name AS detail FROM requests r JOIN users u ON u.id = r.author_id
       WHERE r.house_id = $1 AND r.status = 'OPEN' AND r.kind <> 'APPROVAL'
         AND coalesce((SELECT m.author_id FROM request_messages m WHERE m.request_id = r.id ORDER BY m.created_at DESC LIMIT 1), r.author_id) <> $2 ORDER BY r.created_at`,
      [h.id, user.id],
    ),
    (id) => `requests?open=${id}`,
  )
  const recent = await db.q<HomeFeed['recent'][number]>('SELECT id::text, text, created_at AS "createdAt" FROM events WHERE house_id = $1 AND ($2 OR NOT about_money) ORDER BY events.id DESC LIMIT 100', [h.id, can(h.role, 'viewBudget')])
  res.json({ waiting, recent } satisfies HomeFeed)
})
