// The four everyday actions, tried as each person on the sample house.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { say, type Text } from '@sitecord/shared'
import type { Money, RequestSummary, Task, Work } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
const as = async (key: string) => {
  const b = browser()
  await b.send('POST', `/auth/demo/${key}`)
  return b
}
const [owner, contractor, rep, inspector] = [await as('owner'), await as('contractor'), await as('rep'), await as('inspector')]
const everyone = { owner, contractor, rep, inspector }
const house = (await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA'))
const at = `/houses/${house.id}`
const work = async (): Promise<Work> => (await owner.send('GET', `${at}/work`)).body
const step = async (title: string): Promise<Task> => (await work()).tasks.find((t) => t.stage === 'floor-1' && t.title === title)!
const statuses = async (send: (b: typeof owner) => Promise<{ status: number }>) =>
  Object.fromEntries(await Promise.all(Object.entries(everyone).map(async ([k, b]) => [k, (await send(b)).status])))

test('an update finishes steps, moves progress, and tells the inspector', async () => {
  const before = (await owner.send('GET', at)).body.percent
  const t = await step('Pipes and wiring in the walls')
  const photo = (await contractor.photo(house.id)).body.id
  const update = { id: randomUUID(), body: 'Pipes are in', photoIds: [photo], taskIds: [t.id] }
  assert.equal((await contractor.send('POST', `${at}/updates`, update)).status, 201)
  assert.equal((await contractor.send('POST', `${at}/updates`, update)).status, 201, 'sending it twice is safe')
  const w = await work()
  assert.equal(w.updates.filter((u) => u.id === update.id).length, 1)
  assert.deepEqual(w.updates[0]!.finished, [t.title])
  assert.deepEqual(w.updates[0]!.photos, [photo])
  assert.ok((await owner.send('GET', at)).body.percent > before)
  assert.ok((await inspector.send('GET', `${at}/home`)).body.waiting.some((x: { title: Text }) => say('en', x.title) === t.title))
  assert.equal((await contractor.send('POST', `${at}/updates`, { id: randomUUID() })).status, 400, 'an empty update is refused')
  assert.equal((await inspector.send('POST', `${at}/updates`, { id: randomUUID(), body: 'x' })).status, 403)
})

test('only the inspector can pass a step, and a passed step stays done', async () => {
  const t = await step('Pipes and wiring in the walls')
  const check = (b: typeof owner, body: unknown) => b.send('POST', `${at}/tasks/${t.id}/check`, body)
  for (const b of [owner, contractor, rep]) assert.equal((await check(b, { passed: true })).status, 403)
  assert.equal((await check(inspector, { passed: false })).status, 400, 'a fix needs a reason')
  assert.equal((await check(inspector, { passed: false, note: 'One pipe leaks' })).status, 204)
  assert.equal((await step(t.title)).done, false)
  assert.ok((await contractor.send('GET', `${at}/home`)).body.waiting.some((x: { detail: Text }) => say('en', x.detail).includes('One pipe leaks')))
  assert.equal((await check(inspector, { passed: true })).status, 409, 'it has to be finished again first')
  await contractor.send('PATCH', `${at}/tasks/${t.id}`, { done: true })
  assert.equal((await check(inspector, { passed: true })).status, 204)
  assert.equal((await contractor.send('PATCH', `${at}/tasks/${t.id}`, { done: false })).status, 409)
})

test('whoever does the work adds steps, and only the owner removes them', async () => {
  const added = { id: randomUUID(), stage: 'roof', title: 'Solar panels' }
  for (const b of [owner, inspector]) assert.equal((await b.send('POST', `${at}/tasks`, added)).status, 403)
  assert.equal((await contractor.send('POST', `${at}/tasks`, { ...added, stage: 'moon' })).status, 404)
  assert.equal((await contractor.send('POST', `${at}/tasks`, added)).status, 201)
  assert.equal((await contractor.send('DELETE', `${at}/tasks/${added.id}`)).status, 403)
  assert.equal((await owner.send('DELETE', `${at}/tasks/${added.id}`)).status, 204)
})

test('a cost needs a receipt and the owner’s yes, and stays private', async () => {
  const cost = { id: randomUUID(), what: 'Cement, 200 bags', category: 'MATERIALS', amountPaisa: 3_00_000 * 100, spentOn: '2026-12-20' }
  assert.equal((await contractor.send('POST', `${at}/costs`, cost)).status, 400, 'no receipt')
  const receipt = (await contractor.photo(house.id)).body.id
  const before: Money = (await owner.send('GET', `${at}/money`)).body
  assert.equal((await contractor.send('POST', `${at}/costs`, { ...cost, photoIds: [receipt] })).status, 201)
  const pending: Money = (await owner.send('GET', `${at}/money`)).body
  assert.equal(pending.pendingPaisa, before.pendingPaisa + cost.amountPaisa)
  assert.equal(pending.approvedPaisa, before.approvedPaisa, 'nothing counts as spent before approval')

  const decide = (b: typeof owner) => b.send('POST', `${at}/costs/${cost.id}/decide`, { approve: true })
  for (const b of [contractor, rep, inspector]) assert.equal((await decide(b)).status, 403)
  assert.equal((await decide(owner)).status, 204)
  assert.equal((await decide(owner)).status, 409)
  assert.equal((await owner.send('GET', `${at}/money`)).body.approvedPaisa, before.approvedPaisa + cost.amountPaisa)

  assert.deepEqual(await statuses((b) => b.send('GET', `${at}/money`)), { owner: 200, contractor: 200, rep: 200, inspector: 403 })
  const theirs: Money = (await contractor.send('GET', `${at}/money`)).body
  assert.equal(theirs.budgetPaisa, null)
  assert.ok(theirs.costs.length && theirs.costs.every((c) => c.addedBy === 'Imran Ali'), 'a contractor sees only their own costs')
  assert.equal(await rep.status(`${at}/photos/${receipt}`), 200)
  assert.equal(await inspector.status(`${at}/photos/${receipt}`), 403)
  const history = JSON.stringify((await inspector.send('GET', `${at}/home`)).body)
  assert.ok(!/cost|budget|Rs /i.test(history), 'history hides money from the inspector')
})

test('photos must be real, your own, and used once', async () => {
  assert.equal((await contractor.photo(house.id, new TextEncoder().encode('<script>'))).status, 400)
  const { id } = (await contractor.photo(house.id)).body
  assert.equal(await owner.status(`${at}/photos/${id}`), 403, 'not shared until it is posted')
  assert.equal((await rep.send('POST', `${at}/updates`, { id: randomUUID(), photoIds: [id] })).status, 400)
  assert.equal((await contractor.send('POST', `${at}/updates`, { id: randomUUID(), photoIds: [id] })).status, 201)
  assert.equal((await contractor.send('POST', `${at}/updates`, { id: randomUUID(), photoIds: [id] })).status, 400)
  assert.equal(await browser().status(`${at}/photos/${id}`), 401)
})

test('requests: the owner decides, and priced ones are hidden from the inspector', async () => {
  const ask = { id: randomUUID(), kind: 'APPROVAL', title: 'Better windows', amountPaisa: 90_000 * 100 }
  assert.equal((await inspector.send('POST', `${at}/requests`, ask)).status, 403)
  assert.equal((await contractor.send('POST', `${at}/requests`, ask)).status, 201)
  const seen = async (b: typeof owner) => (await b.send('GET', `${at}/requests`)).body.some((r: RequestSummary) => r.id === ask.id)
  assert.deepEqual([await seen(owner), await seen(inspector)], [true, false])
  assert.equal((await inspector.send('GET', `${at}/requests/${ask.id}`)).status, 404)
  assert.equal((await inspector.send('POST', `${at}/requests/${ask.id}/messages`, { id: randomUUID(), body: 'hi' })).status, 404)
  const close = (b: typeof owner, approve?: boolean) => b.send('POST', `${at}/requests/${ask.id}/close`, { approve })
  assert.equal((await close(contractor, true)).status, 403)
  assert.equal((await close(owner)).status, 409, 'a yes or no is needed')
  assert.equal((await close(owner, true)).status, 204)
  assert.equal((await close(owner, false)).status, 409)

  const question = { id: randomUUID(), kind: 'QUESTION', title: 'Which door first?' }
  assert.equal((await inspector.send('POST', `${at}/requests`, question)).status, 201)
  assert.equal((await owner.send('POST', `${at}/requests/${question.id}/messages`, { id: randomUUID(), body: 'The front' })).status, 201)
  assert.equal((await inspector.send('GET', `${at}/requests/${question.id}`)).body.messages[0].body, 'The front')
  assert.equal((await contractor.send('POST', `${at}/requests/${question.id}/close`)).status, 403)
  assert.equal((await inspector.send('POST', `${at}/requests/${question.id}/close`)).status, 204)
})

test('an update that waited for a signal keeps the time it was written', async () => {
  const send = async (minutes: number) => {
    const id = randomUUID()
    const res = await contractor.send('POST', `${at}/updates`, { id, body: 'Later', writtenAt: new Date(Date.now() - minutes * 60_000).toISOString() })
    assert.equal(res.status, 201)
    return (await work()).updates.find((u) => u.id === id)!.writtenAt
  }
  assert.ok(await send(180))
  assert.equal(await send(1), null, 'sent straight away')
  assert.equal(await send(-600), null, 'a date in the future is ignored')
})

test('the longest note still gets through, live message included', async () => {
  const live = await owner.live()
  assert.equal((await contractor.send('POST', `${at}/updates`, { id: randomUUID(), body: 'لینٹر '.repeat(330) })).status, 201)
  assert.ok(await live.next())
  live.close()
})

test('history can only grow', async () => {
  await assert.rejects(db.q("UPDATE events SET text = 'nothing happened'"), /history cannot be changed/)
  await assert.rejects(db.q('DELETE FROM events'), /history cannot be changed/)
})

test('strangers get nothing', async () => {
  const stranger = browser()
  await stranger.send('POST', '/auth/register', { name: 'Someone Else', email: 'else@example.test', password: 'long enough words' })
  for (const path of ['home', 'work', 'money', 'requests', 'joins']) assert.equal((await stranger.send('GET', `${at}/${path}`)).status, 404, path)
  assert.equal((await stranger.send('POST', `${at}/updates`, { id: randomUUID(), body: 'x' })).status, 404)
  assert.equal((await stranger.photo(house.id)).status, 404)
})
