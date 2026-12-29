import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import type { Inspector, Join, Member } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { app, browser, db, stop } = await boot()
after(stop)
const as = async (key: string) => {
  const b = browser()
  await b.send('POST', `/auth/demo/${key}`)
  return b
}
const join = async (name: string) => {
  const b = browser()
  const { body } = await b.send('POST', '/auth/register', { name, email: `${name.toLowerCase()}@example.test`, password: 'long enough words' })
  return Object.assign(b, { id: body.id as string })
}
const owner = await as('owner')
const house = (await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('Parents'))
const at = `/houses/${house.id}`
const members = async (): Promise<Member[]> => (await owner.send('GET', at)).body.members

test('a link lets someone ask, and only the owner can say yes', async () => {
  const { token } = (await owner.send('POST', `${at}/invites`, { role: 'SUPERVISOR' })).body
  assert.equal((await owner.send('POST', `${at}/invites`, { role: 'SUPERVISOR' })).body.token, token, 'the same link is reused')
  assert.equal((await owner.send('POST', `${at}/invites`, { role: 'KING' })).status, 400)
  assert.equal((await browser().send('GET', `/invites/${token}`)).body.houseName, house.name, 'readable before signing in')
  assert.equal((await browser().send('GET', '/invites/nope')).status, 404)

  const zain = await join('Zain')
  assert.equal((await browser().send('POST', `/invites/${token}/join`)).status, 401)
  assert.equal((await zain.send('POST', `/invites/${token}/join`)).status, 201)
  assert.equal((await zain.send('GET', at)).status, 404, 'asking gives no access')
  const [waiting] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  assert.equal(waiting!.person, 'Zain')
  assert.equal((await zain.send('POST', `/joins/${waiting!.id}/answer`, { accept: true })).status, 403)
  assert.equal((await (await as('contractor')).send('POST', `/joins/${waiting!.id}/answer`, { accept: true })).status, 404)
  assert.equal((await owner.send('POST', `/joins/${waiting!.id}/answer`, { accept: true })).status, 204)
  assert.equal((await zain.send('GET', at)).body.role, 'SUPERVISOR')
  assert.equal((await zain.send('GET', `${at}/money`)).status, 403)
  assert.equal((await zain.send('POST', `${at}/invites`, { role: 'CONTRACTOR' })).status, 403)
  assert.equal((await zain.send('POST', `/invites/${token}/join`)).status, 409)

  assert.equal((await zain.send('DELETE', `${at}/members/${(await members())[0]!.id}`)).status, 403)
  assert.equal((await owner.send('DELETE', `${at}/members/${zain.id}`)).status, 204)
  assert.equal((await zain.send('GET', at)).status, 404)
})

test('expired links stop working', async () => {
  const { token } = (await owner.send('POST', `${at}/invites`, { role: 'CONTRACTOR' })).body
  await db.q('UPDATE invites SET expires_at = now() WHERE token = $1', [token])
  assert.equal((await browser().send('GET', `/invites/${token}`)).status, 404)
})

test('an inspector can list themselves, be asked, and accept', async () => {
  const omar = await join('Omar')
  const profile = { city: 'Karachi', years: 9, feePaisa: 12_000 * 100, licence: 'PEC 12345', about: 'Houses', listed: true }
  assert.equal((await omar.send('GET', '/me/inspector')).body, null)
  assert.equal((await omar.send('PUT', '/me/inspector', { ...profile, licence: '' })).status, 400)
  assert.equal((await omar.send('PUT', '/me/inspector', profile)).status, 200)
  const inCity = (await owner.send('GET', '/inspectors?city=karachi')).body as Inspector[]
  assert.ok(inCity.some((i) => i.id === omar.id) && inCity.every((i) => i.city === 'Karachi'))
  assert.equal((await browser().send('GET', '/inspectors')).status, 401)

  assert.equal((await owner.send('POST', `${at}/inspectors/${omar.id}`, { note: 'Footings please' })).status, 201)
  assert.equal((await owner.send('POST', `${at}/inspectors/${omar.id}`, {})).status, 409)
  const [asked] = (await omar.send('GET', '/joins')).body as Join[]
  assert.equal(asked!.note, 'Footings please')
  assert.equal((await owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true })).status, 403, 'the inspector has to agree')
  assert.equal((await omar.send('POST', `/joins/${asked!.id}/answer`, { accept: true })).status, 204)
  assert.equal((await omar.send('GET', at)).body.role, 'INSPECTOR')
})

test('nobody can both build and inspect the same house', async () => {
  const sara = await join('Sara')
  const enter = async (role: string) => {
    const { token } = (await owner.send('POST', `${at}/invites`, { role })).body
    return sara.send('POST', `/invites/${token}/join`)
  }
  await enter('CONTRACTOR')
  const [asked] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  await owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true })
  await sara.send('POST', `${at}/updates`, { id: randomUUID(), body: 'Bricks laid' })
  const { updates } = (await sara.send('GET', `${at}/work`)).body
  assert.equal((await sara.send('DELETE', `${at}/updates/${updates[0].id}`)).status, 204)
  await sara.send('DELETE', `${at}/members/${sara.id}`)
  assert.equal((await enter('INSPECTOR')).status, 409, 'removing the update does not hide the work')
  assert.equal((await enter('SUPERVISOR')).status, 201)
})

const letIn = async (b: typeof owner, role: string, answer: object = {}) => {
  const { token } = (await owner.send('POST', `${at}/invites`, { role })).body
  assert.equal((await b.send('POST', `/invites/${token}/join`)).status, 201)
  const [asked] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  return owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true, ...answer })
}

test('someone invited in the wrong role can still inspect, if they never worked here', async () => {
  const bilal = await join('Bilal')
  await letIn(bilal, 'SUPERVISOR')
  await owner.send('DELETE', `${at}/members/${bilal.id}`)
  assert.equal((await letIn(bilal, 'INSPECTOR')).status, 204)
  assert.equal((await bilal.send('GET', at)).body.role, 'INSPECTOR')
})

test('a second link corrects the role someone asked for', async () => {
  const hina = await join('Hina')
  const link = async (role: string) => (await owner.send('POST', `${at}/invites`, { role })).body.token
  await hina.send('POST', `/invites/${await link('SUPERVISOR')}/join`)
  await hina.send('POST', `/invites/${await link('LOCAL_REP')}/join`)
  const asked = ((await owner.send('GET', `${at}/joins`)).body as Join[]).filter((j) => j.person === 'Hina')
  assert.deepEqual(asked.map((j) => j.role), ['LOCAL_REP'])
  assert.equal((await owner.send('POST', `/joins/${asked[0]!.id}/answer`, { accept: true, role: 'SUPERVISOR' })).status, 409, 'the owner was looking at the old role')
  await owner.send('POST', `/joins/${asked[0]!.id}/answer`, { accept: false })
})

test('a contractor sets a house up and hands it to its owner', async () => {
  const [builder, client, late] = [await join('Builder'), await join('Client'), await join('Late')]
  const id = randomUUID()
  const its = `/houses/${id}`
  await builder.send('POST', '/houses', { id, widthFt: 35, depthFt: 65, floors: 2, city: 'Lahore', forClient: true })
  assert.equal((await builder.send('GET', its)).body.forClient, true)
  const cost = { id: randomUUID(), what: 'Site shed', category: 'OTHER', amountPaisa: 90_000 * 100, spentOn: '2026-12-20' }
  assert.equal((await builder.send('POST', `${its}/costs`, cost)).status, 201)
  const { token } = (await builder.send('POST', `${its}/invites`, { role: 'OWNER' })).body
  assert.equal((await client.send('GET', `/invites/${token}`)).body.role, 'OWNER')
  for (const b of [client, late]) assert.equal((await b.send('POST', `/invites/${token}/join`)).status, 201)
  const joins = (await builder.send('GET', `${its}/joins`)).body as Join[]
  const answer = (who: string, body: object) => builder.send('POST', `/joins/${joins.find((j) => j.person === who)!.id}/answer`, { accept: true, ...body })
  assert.equal((await client.send('GET', its)).status, 404, 'asking gives no access')
  assert.equal((await answer('Client', {})).status, 409, 'a house is never given away by a plain yes')
  const both = await Promise.all([answer('Client', { role: 'OWNER', stayAs: 'CONTRACTOR' }), answer('Late', { role: 'OWNER', stayAs: 'CONTRACTOR' })])
  assert.deepEqual(both.map((r) => r.status).sort(), [204, 404], 'only one person can receive it')
  const owned = both[0]!.status === 204 ? client : late
  const h = (await owned.send('GET', its)).body
  assert.deepEqual([h.role, h.forClient, h.members.map((m: Member) => m.role)], ['OWNER', false, ['OWNER', 'CONTRACTOR']])
  assert.equal((await builder.send('GET', its)).body.role, 'CONTRACTOR')
  assert.equal((await builder.send('POST', `${its}/costs/${cost.id}/decide`, { approve: true })).status, 403)
  const { costs, approvedPaisa } = (await owned.send('GET', `${its}/money`)).body
  assert.deepEqual([costs[0].status, approvedPaisa], ['PENDING', 0], 'the new owner decides what the contractor added')
  assert.equal((await owned.send('GET', `/invites/${token}`)).status, 404)
})

test('houses from before steps existed get them, keeping their place', async () => {
  const { StepsService } = await import('../src/houses/steps.service.ts')
  const backfillTasks = () => app.get(StepsService).backfill()
  const id = randomUUID()
  await db.q("INSERT INTO houses (id, name, area, city, width_ft, depth_ft, floors, stage_index, stage_progress) VALUES ($1, 'Old', '', 'Lahore', 35, 65, 2, 3, 40)", [id])
  await backfillTasks()
  await backfillTasks()
  const [h] = await db.q('SELECT stage_index, percent, (SELECT count(*)::int FROM tasks WHERE house_id = h.id) AS tasks FROM houses h WHERE id = $1', [id])
  assert.equal(h!.stage_index, 3)
  assert.equal(h!.tasks, 30)
  assert.ok(h!.percent > 45 && h!.percent < 60)
})
