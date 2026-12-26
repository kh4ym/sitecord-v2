import { Router } from 'express'
import { can, type HomeFeed, type Key, type Msg, type Text } from '@sitecord/shared'
import { currentUser } from '../auth/sessions.ts'
import { db } from '../db/index.ts'
import { houseFor } from '../services/house.ts'

export const homeRoutes = Router({ mergeParams: true })

/** What needs this person, then what happened lately. */
homeRoutes.get('/home', async (req, res) => {
  const user = currentUser(req)
  const h = await houseFor(req, 'viewHouse')
  const waiting: HomeFeed['waiting'] = []
  const add = (key: string, title: Text, detail: Msg, link: string) => waiting.push({ key, title, detail, link })
  const step = (title: string): Msg => ({ t: '{$steps}', p: { steps: title } })

  if (can(h.role, 'decide')) {
    for (const j of await db.q("SELECT j.id, u.name FROM joins j JOIN users u ON u.id = j.user_id WHERE j.house_id = $1 AND j.status = 'PENDING' AND j.awaiting = 'OWNER'", [h.id]))
      add(j.id, { t: '{name} wants to join', p: { name: j.name } }, { t: 'Say yes or no' }, 'people')
    for (const c of await db.q("SELECT c.id, c.what, u.name FROM costs c JOIN users u ON u.id = c.added_by WHERE c.house_id = $1 AND c.status = 'PENDING' ORDER BY c.created_at", [h.id]))
      add(c.id, c.what, { t: 'Cost to approve, from {name}', p: { name: c.name } }, 'money')
  }
  if (can(h.role, 'check'))
    for (const s of await db.q('SELECT id, title FROM tasks WHERE house_id = $1 AND removed_at IS NULL AND needs_check AND done_at IS NOT NULL AND done_by IS NOT NULL AND passed IS NULL ORDER BY done_at', [h.id]))
      add(s.id, step(s.title), { t: 'Ready for you to check' }, 'build')
  if (can(h.role, 'doWork'))
    for (const s of await db.q('SELECT id, title, check_note FROM tasks WHERE house_id = $1 AND removed_at IS NULL AND passed = false AND done_at IS NULL', [h.id]))
      add(s.id, step(s.title), { t: 'Needs fixing: {note}', p: { note: s.check_note } }, 'build')

  // Approvals wait for the owner. Questions and problems wait for anyone but the last person who spoke.
  const asks: Record<string, Key> = { APPROVAL: '{name} needs a yes or no', PROBLEM: 'Problem from {name}', QUESTION: 'Question from {name}' }
  const requests = await db.q(
    `SELECT r.id, r.title, r.kind, u.name FROM requests r JOIN users u ON u.id = r.author_id
     WHERE r.house_id = $1 AND r.status = 'OPEN' AND CASE WHEN r.kind = 'APPROVAL' THEN $3
       ELSE coalesce((SELECT m.author_id FROM request_messages m WHERE m.request_id = r.id ORDER BY m.created_at DESC LIMIT 1), r.author_id) <> $2 END
     ORDER BY r.kind = 'APPROVAL' DESC, r.created_at`,
    [h.id, user.id, can(h.role, 'decide')],
  )
  for (const r of requests) add(r.id, r.title, { t: asks[r.kind]!, p: { name: r.name } }, `requests?open=${r.id}`)

  const recent = await db.q<HomeFeed['recent'][number]>('SELECT id::text, text, msg, created_at AS "createdAt" FROM events WHERE house_id = $1 AND ($2 OR NOT about_money) ORDER BY events.id DESC LIMIT 100', [h.id, can(h.role, 'viewBudget')])
  res.json({ waiting, recent } satisfies HomeFeed)
})
