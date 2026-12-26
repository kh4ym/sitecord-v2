import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { ROLES, ROLE_LABELS, STAY_AS, can, englishCity, inspectorSchema, inviteSchema, type Inspector, type InspectorProfile, type InviteInfo, type Join, type Key, type Role } from '@sitecord/shared'
import { z } from 'zod'
import { currentUser } from '../auth/sessions.ts'
import { db, type Query } from '../db/index.ts'
import { conflict, forbidden, notFound } from '../lib/errors.ts'
import { parse, rateLimit } from '../lib/http.ts'
import { publish } from '../realtime/hub.ts'
import { notify } from '../realtime/notify.ts'
import { happened, houseFor, idParam, membersOf } from '../services/house.ts'

/** Routes under one house. */
export const housePeopleRoutes = Router({ mergeParams: true })
/** Routes for the signed-in person, across houses. */
export const peopleRoutes = Router()

const JOINS = `SELECT j.id, j.house_id AS "houseId", h.name AS "houseName", h.city, u.name AS person, j.role, j.awaiting, j.note, j.created_at AS "createdAt"
  FROM joins j JOIN houses h ON h.id = j.house_id AND h.archived_at IS NULL JOIN users u ON u.id = j.user_id WHERE j.status = 'PENDING'`

// What someone did decides whether they can inspect, not the role they were once given by mistake.
// This is read from the permanent history, which nobody can tidy up afterwards.
const BUILT: Key[] = ['{name} added the house', '{name} handed the house to {person}', '{name} posted an update. {note}', '{name} posted an update. Finished: {$steps}', '{name} posted new photos', '{name} finished: {$steps}', '{name} added a cost: {what}, {#money}']
const INSPECTED: Key[] = ['{name} checked and passed: {$steps}', '{name} asked for a fix: {$steps}. {note}']

/** Refuses people who can't take this role here. Inspectors must never have worked on the house. */
async function checkCanJoin(q: Query, houseId: string, userId: string, role: Role) {
  const [now] = await q('SELECT role FROM house_members WHERE house_id = $1 AND user_id = $2 AND removed_at IS NULL', [houseId, userId])
  // Someone already helping on the house can still become its owner.
  if (now && (role !== 'OWNER' || now.role === 'OWNER')) throw conflict('Already part of this house')
  const [did] = await q("SELECT 1 FROM events WHERE house_id = $1 AND actor_id = $2 AND ((msg IS NULL AND $4) OR msg->>'t' = ANY($3)) LIMIT 1", [houseId, userId, role === 'INSPECTOR' ? BUILT : INSPECTED, role === 'INSPECTOR'])
  if (did) throw conflict('An inspector has to be independent, so nobody can both build and inspect the same house')
}

/** Gives the house to its real owner. Whoever set it up stays on in the role they chose. */
async function handOver(q: Query, houseId: string, from: { id: string; name: string }, to: { id: string; name: string }, stayAs: Role) {
  await q('UPDATE house_members SET role = $3 WHERE house_id = $1 AND user_id = $2', [houseId, from.id, stayAs])
  // A contractor's own costs were never approved by anyone else, so the new owner decides them.
  if (stayAs !== 'LOCAL_REP') await q("UPDATE costs SET status = 'PENDING', decided_by = NULL, decided_at = NULL WHERE house_id = $1 AND added_by = $2 AND decided_by = $2 AND status = 'APPROVED'", [houseId, from.id])
  await q('UPDATE houses SET for_client = false WHERE id = $1', [houseId])
  await q("DELETE FROM invites WHERE house_id = $1 AND role = 'OWNER'", [houseId])
  await q("UPDATE joins SET status = 'DECLINED' WHERE house_id = $1 AND role = 'OWNER' AND status = 'PENDING'", [houseId])
  await happened(q, { houseId, actorId: from.id, text: { t: '{name} handed the house to {person}', p: { name: from.name, person: to.name } } })
}

housePeopleRoutes.post('/invites', async (req, res) => {
  const user = currentUser(req)
  const { role } = parse(inviteSchema, req.body)
  const token = await db.tx(async (q) => {
    const h = await houseFor(req, 'managePeople', q, true)
    // One link per role, reused while it has at least a few days left.
    const [open] = await q("SELECT token FROM invites WHERE house_id = $1 AND role = $2 AND expires_at > now() + interval '3 days' LIMIT 1", [h.id, role])
    if (open) return open.token as string
    const fresh = randomBytes(12).toString('base64url')
    await q("INSERT INTO invites (token, house_id, role, created_by, expires_at) VALUES ($1, $2, $3, $4, now() + interval '14 days')", [fresh, h.id, role, user.id])
    return fresh
  })
  res.json({ token })
})

async function findInvite(q: Query, token: string) {
  const [i] = await q(
    `SELECT i.house_id AS "houseId", i.role, h.name AS "houseName", h.city, u.name AS "invitedBy" FROM invites i
     JOIN houses h ON h.id = i.house_id AND h.archived_at IS NULL JOIN users u ON u.id = i.created_by WHERE i.token = $1 AND i.expires_at > now()`,
    [token],
  )
  if (!i) throw notFound('This invite has expired. Ask for a new link.')
  return i as InviteInfo & { houseId: string }
}
const inviteLimit = rateLimit(60, 15 * 60_000)

peopleRoutes.get('/invites/:token', inviteLimit, async (req, res) => {
  const { houseName, city, role, invitedBy } = await findInvite(db.q, String(req.params.token))
  res.json({ houseName, city, role, invitedBy } satisfies InviteInfo)
})

peopleRoutes.post('/invites/:token/join', inviteLimit, async (req, res) => {
  const user = currentUser(req)
  await db.tx(async (q) => {
    const i = await findInvite(q, String(req.params.token))
    await q('SELECT 1 FROM houses WHERE id = $1 FOR UPDATE', [i.houseId])
    await checkCanJoin(q, i.houseId, user.id, i.role)
    const made = await q("INSERT INTO joins (house_id, user_id, role, awaiting) VALUES ($1, $2, $3, 'OWNER') ON CONFLICT (house_id, user_id) WHERE status = 'PENDING' DO UPDATE SET role = EXCLUDED.role, awaiting = 'OWNER' WHERE joins.role <> EXCLUDED.role RETURNING id", [i.houseId, user.id, i.role])
    if (!made.length) return
    await happened(q, { houseId: i.houseId, actorId: user.id, text: { t: '{name} asked to join as {~role}', p: { name: user.name, role: ROLE_LABELS[i.role] } }, tell: { who: 'managePeople', title: { t: '{name} wants to join', p: { name: user.name } }, body: { t: 'As {~role}', p: { role: ROLE_LABELS[i.role] } }, link: '/people' } })
  })
  res.status(201).json({ ok: true })
})

/** What is waiting for this person, or that they are waiting for. */
peopleRoutes.get('/joins', async (req, res) => {
  res.json(await db.q<Join>(`${JOINS} AND j.user_id = $1 ORDER BY j.created_at DESC`, [currentUser(req).id]))
})
housePeopleRoutes.get('/joins', async (req, res) => {
  const h = await houseFor(req, 'managePeople')
  res.json(await db.q<Join>(`${JOINS} AND j.house_id = $1 ORDER BY j.created_at DESC`, [h.id]))
})

peopleRoutes.post('/joins/:joinId/answer', async (req, res) => {
  const user = currentUser(req)
  const { accept, role, stayAs } = parse(z.object({ accept: z.boolean(), role: z.enum(ROLES).optional(), stayAs: z.enum(STAY_AS).default('CONTRACTOR') }), req.body)
  await db.tx(async (q) => {
    // Answers for one house take turns, so it can never end up with two owners. The house is always locked before the request.
    await q('SELECT 1 FROM houses WHERE id = (SELECT house_id FROM joins WHERE id = $1) FOR UPDATE', [idParam(req, 'joinId')])
    const [j] = await q("SELECT j.*, u.name AS person FROM joins j JOIN users u ON u.id = j.user_id WHERE j.id = $1 AND j.status = 'PENDING' FOR UPDATE OF j", [idParam(req, 'joinId')])
    if (!j) throw notFound('That has already been answered')
    const owner = (await membersOf(q, j.house_id)).find((m) => m.role === 'OWNER')
    const isOwner = owner?.id === user.id
    const isPerson = j.user_id === user.id
    if (!isOwner && !isPerson) throw notFound('That has already been answered')
    // Only the side being asked can say yes. Either side can call it off.
    if (accept && !(j.awaiting === 'OWNER' ? isOwner : isPerson)) throw forbidden('The other person has to answer this')
    // The yes has to be for the role on the screen. Giving a house away always names it.
    if (accept && (role ?? (j.role === 'OWNER' ? null : j.role)) !== j.role) throw conflict('This request has just changed. Look at it again.')
    await q('UPDATE joins SET status = $2 WHERE id = $1', [j.id, accept ? 'APPROVED' : 'DECLINED'])
    if (accept) {
      await checkCanJoin(q, j.house_id, j.user_id, j.role)
      await q(
        `INSERT INTO house_members (house_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (house_id, user_id) DO UPDATE SET role = EXCLUDED.role, joined_at = now(), removed_at = NULL`,
        [j.house_id, j.user_id, j.role],
      )
      if (j.role === 'OWNER') await handOver(q, j.house_id, owner!, { id: j.user_id, name: j.person }, stayAs)
    }
    const other = isOwner && !isPerson ? j.user_id : owner!.id
    if (!accept || j.role !== 'OWNER') await happened(q, { houseId: j.house_id, actorId: user.id, text: { t: accept ? '{name} joined as {~role}' : '{name} will not be joining as {~role}', p: { name: j.person, role: ROLE_LABELS[j.role as Role] } } })
    const [h] = await q('SELECT name FROM houses WHERE id = $1', [j.house_id])
    const inHouse = accept || other === owner!.id
    await notify(q, [other], {
      houseId: j.house_id,
      title: isOwner ? { t: accept ? 'Welcome to {house}' : '{house} is not adding you right now', p: { house: h!.name } } : { t: accept ? '{name} said yes' : '{name} said no', p: { name: j.person } },
      link: inHouse ? `/h/${j.house_id}${other === owner!.id ? '/people' : ''}` : undefined,
    })
    await publish(q, [user.id, other], { type: 'house.changed', houseId: j.house_id })
  })
  res.status(204).end()
})

housePeopleRoutes.delete('/members/:userId', async (req, res) => {
  const user = currentUser(req)
  const target = idParam(req, 'userId')
  await db.tx(async (q) => {
    const h = await houseFor(req, 'viewHouse', q, true)
    if (target !== user.id && !can(h.role, 'managePeople')) throw forbidden()
    const [m] = await q("UPDATE house_members m SET removed_at = now() FROM users u WHERE m.house_id = $1 AND m.user_id = $2 AND u.id = m.user_id AND m.removed_at IS NULL AND m.role <> 'OWNER' RETURNING u.name", [h.id, target])
    if (!m) throw conflict('The owner cannot be removed')
    await happened(q, { houseId: h.id, actorId: user.id, text: target === user.id ? { t: '{name} left the house', p: { name: m.name } } : { t: '{name} removed {person}', p: { name: user.name, person: m.name } } })
    if (target !== user.id) await notify(q, [target], { title: { t: 'You are no longer part of {house}', p: { house: h.name } } })
    await publish(q, [target], { type: 'house.changed', houseId: h.id })
  })
  res.status(204).end()
})

peopleRoutes.get('/inspectors', async (req, res) => {
  currentUser(req)
  const city = englishCity(String(req.query.city ?? '').trim().slice(0, 60))
  res.json(
    await db.q<Inspector>(
      `SELECT u.id, u.name, i.city, i.years, i.fee_paisa::float8 AS "feePaisa", i.licence, i.about FROM inspectors i JOIN users u ON u.id = i.user_id
       WHERE i.listed AND ($1 = '' OR lower(i.city) = lower($1)) ORDER BY i.years DESC, u.name LIMIT 100`,
      [city],
    ),
  )
})
peopleRoutes.get('/me/inspector', async (req, res) => {
  const [p] = await db.q<InspectorProfile>('SELECT city, years, fee_paisa::float8 AS "feePaisa", licence, about, listed FROM inspectors WHERE user_id = $1', [currentUser(req).id])
  res.json(p ?? null)
})
peopleRoutes.put('/me/inspector', async (req, res) => {
  const p = parse(inspectorSchema, req.body)
  await db.q(
    `INSERT INTO inspectors (user_id, city, years, fee_paisa, licence, about, listed) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id) DO UPDATE SET city = $2, years = $3, fee_paisa = $4, licence = $5, about = $6, listed = $7`,
    [currentUser(req).id, p.city, p.years, p.feePaisa, p.licence, p.about, p.listed],
  )
  res.json(p)
})

housePeopleRoutes.post('/inspectors/:userId', async (req, res) => {
  const user = currentUser(req)
  const target = idParam(req, 'userId')
  const { note } = parse(z.object({ note: z.string().trim().max(500).default('') }), req.body ?? {})
  await db.tx(async (q) => {
    const h = await houseFor(req, 'managePeople', q, true)
    const [i] = await q('SELECT u.name FROM inspectors i JOIN users u ON u.id = i.user_id WHERE i.user_id = $1 AND i.listed', [target])
    if (!i) throw notFound('That inspector is no longer listed')
    await checkCanJoin(q, h.id, target, 'INSPECTOR')
    const made = await q("INSERT INTO joins (house_id, user_id, role, awaiting, note) VALUES ($1, $2, 'INSPECTOR', 'PERSON', $3) ON CONFLICT (house_id, user_id) WHERE status = 'PENDING' DO NOTHING RETURNING id", [h.id, target, note || null])
    if (!made.length) throw conflict('You have already asked them')
    await happened(q, { houseId: h.id, actorId: user.id, text: { t: '{name} asked {person} to inspect', p: { name: user.name, person: i.name } } })
    await notify(q, [target], { title: { t: '{name} would like you to inspect a house', p: { name: user.name } }, body: { t: '{house}, {$city}', p: { house: h.name, city: h.city } }, link: '/' })
  })
  res.status(201).json({ ok: true })
})
