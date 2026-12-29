// Putting mistakes right, and being told what matters.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { say, type Cost, type HomeFeed, type Money, type Msg, type NotificationList, type Work } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
const as = async (key: string) => {
  const b = browser()
  await b.send('POST', `/auth/demo/${key}`)
  return b
}
const [owner, contractor, rep, inspector] = [await as('owner'), await as('contractor'), await as('rep'), await as('inspector')]
const at = `/houses/${(await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA')).id}`
const houseId = at.split('/')[2]!
const money = async (b = owner): Promise<Money> => (await b.send('GET', `${at}/money`)).body
const costOf = async (id: string, b = owner): Promise<Cost> => (await money(b)).costs.find((c) => c.id === id)!
const alerts = async (b: typeof owner) => ((await b.send('GET', '/notifications')).body as NotificationList).items
const waiting = async (b: typeof owner) => ((await b.send('GET', `${at}/home`)).body as HomeFeed).waiting.map((w) => `${say('en', w.title)} | ${say('en', w.detail)}`)
const edit = { what: 'Sand, 3 trolleys', category: 'MATERIALS', amountPaisa: 45_000 * 100, spentOn: '2026-12-20' }
const addCost = async (over: object = {}) => {
  const id = randomUUID()
  const photo = (await contractor.photo(houseId)).body.id
  assert.equal((await contractor.send('POST', `${at}/costs`, { ...edit, id, amountPaisa: 4_50_000 * 100, photoIds: [photo], ...over })).status, 201)
  return { id, photo }
}

test('a cost can be corrected until it is approved, and never approved unseen', async () => {
  const { id } = await addCost()
  for (const b of [owner, rep]) assert.equal((await b.send('PATCH', `${at}/costs/${id}`, edit)).status, 403)
  assert.equal((await inspector.send('PATCH', `${at}/costs/${id}`, edit)).status, 403)
  assert.equal((await contractor.send('PATCH', `${at}/costs/${id}`, edit)).status, 204)
  const decide = (body: object) => owner.send('POST', `${at}/costs/${id}/decide`, body)
  assert.equal((await decide({ approve: true, amountPaisa: 4_50_000 * 100 })).status, 409, 'the owner was looking at the old amount')
  assert.equal((await decide({ approve: true, amountPaisa: edit.amountPaisa })).status, 204)
  assert.equal((await contractor.send('PATCH', `${at}/costs/${id}`, edit)).status, 409)
  assert.equal((await contractor.send('DELETE', `${at}/costs/${id}`)).status, 409)
  const { recent } = (await owner.send('GET', `${at}/home`)).body as HomeFeed
  assert.ok(recent.some((e) => e.text.includes('from Rs 4.5 lakh to Rs 45,000')), 'history keeps both amounts')
  assert.ok(!JSON.stringify((await inspector.send('GET', `${at}/home`)).body).includes('Sand'), 'and hides them from the inspector')
})

test('declining needs a reason, which the contractor can act on', async () => {
  const { id } = await addCost()
  assert.ok((await owner.send('POST', `${at}/costs/${id}/decide`, { approve: false })).body.fields.note)
  assert.equal((await owner.send('POST', `${at}/costs/${id}/decide`, { approve: false, note: 'The receipt says 45,000' })).status, 204)
  assert.equal((await costOf(id, contractor)).note, 'The receipt says 45,000')
  const [alert] = await alerts(contractor)
  assert.ok(alert!.title === 'Cost declined' && !JSON.stringify(alert).includes('45,000'), 'amounts stay out of alerts')
  assert.equal((await contractor.send('PATCH', `${at}/costs/${id}`, edit)).status, 204)
  const again = await costOf(id)
  assert.deepEqual([again.status, again.note, again.amountPaisa], ['PENDING', null, edit.amountPaisa])
  assert.equal((await alerts(owner))[0]!.title, 'A cost needs your approval')
})

test('a cost can be taken back, with its receipt', async () => {
  const { id, photo } = await addCost()
  assert.equal((await owner.send('DELETE', `${at}/costs/${id}`)).status, 403)
  assert.equal((await contractor.send('DELETE', `${at}/costs/${id}`)).status, 204)
  assert.equal(await costOf(id), undefined)
  assert.equal(await contractor.status(`${at}/photos/${photo}`), 404)
})

test('the owner can correct their own cost, which stays approved', async () => {
  const id = randomUUID()
  await owner.send('POST', `${at}/costs`, { ...edit, id, amountPaisa: 100 * 100 })
  assert.equal((await owner.send('PATCH', `${at}/costs/${id}`, edit)).status, 204)
  assert.deepEqual([(await costOf(id)).status, (await costOf(id)).amountPaisa], ['APPROVED', edit.amountPaisa])
  assert.equal((await owner.send('POST', `${at}/costs/${id}/decide`, { approve: false })).status, 204, 'and take it out without explaining to themselves')
})

test('an agreed extra waits in Money until its cost is added', async () => {
  const id = randomUUID()
  await contractor.send('POST', `${at}/requests`, { id, kind: 'APPROVAL', title: 'Marble in the lounge', amountPaisa: 50_000 * 100 })
  const extra = async (b = owner) => (await money(b)).extras.find((e) => e.id === id)
  assert.equal(await extra(), undefined, 'nothing until the owner says yes')
  const early = await contractor.send('POST', `${at}/costs`, { ...edit, id: randomUUID(), requestId: id, photoIds: [(await contractor.photo(houseId)).body.id] })
  assert.equal(early.status, 404)
  const before = (await money()).approvedPaisa
  await owner.send('POST', `${at}/requests/${id}/close`, { approve: true })
  assert.equal((await extra())!.amountPaisa, 50_000 * 100)
  assert.ok(await extra(contractor))
  assert.equal((await money()).approvedPaisa, before, 'a yes is not a payment')
  const cost = await addCost({ requestId: id })
  assert.equal(await extra(), undefined)
  await owner.send('POST', `${at}/costs/${cost.id}/decide`, { approve: false, note: 'Not laid yet' })
  assert.ok(await extra(), 'a declined cost puts it back')
})

test('an update can be corrected or removed for a day, by whoever wrote it', async () => {
  const id = randomUUID()
  const photo = (await contractor.photo(houseId)).body.id
  await contractor.send('POST', `${at}/updates`, { id, body: 'Colums done', photoIds: [photo] })
  const find = async (b: typeof owner) => ((await b.send('GET', `${at}/work`)).body as Work).updates.find((u) => u.id === id)
  assert.deepEqual([(await find(contractor))!.changeable, (await find(owner))!.changeable], [true, false])
  for (const method of ['PATCH', 'DELETE']) assert.equal((await owner.send(method, `${at}/updates/${id}`, { body: 'x', workers: null })).status, 403)
  assert.equal((await contractor.send('PATCH', `${at}/updates/${id}`, { body: 'Columns done', workers: 6 })).status, 204)
  const fixed = (await find(owner))!
  assert.deepEqual([fixed.body, fixed.workers, fixed.edited, fixed.photos], ['Columns done', 6, true, [photo]])

  await db.q("UPDATE updates SET created_at = now() - interval '2 days' WHERE id = $1", [id])
  assert.equal((await contractor.send('DELETE', `${at}/updates/${id}`)).status, 409, 'after a day it is part of the record')
  assert.equal((await find(contractor))!.changeable, false)
  await db.q('UPDATE updates SET created_at = now() WHERE id = $1', [id])
  assert.equal((await contractor.send('DELETE', `${at}/updates/${id}`)).status, 204)
  assert.equal(await find(owner), undefined)
  assert.equal(await contractor.status(`${at}/photos/${photo}`), 404)
  assert.ok(((await owner.send('GET', `${at}/home`)).body as HomeFeed).recent[0]!.text.endsWith('removed an update'))

  const words = randomUUID()
  await contractor.send('POST', `${at}/updates`, { id: words, body: 'Only words' })
  assert.equal((await contractor.send('PATCH', `${at}/updates/${words}`, { body: ' ', workers: null })).status, 400, 'it cannot be emptied')
})

test('the owner hears when a step is ticked or reopened', async () => {
  const { tasks } = (await owner.send('GET', `${at}/work`)).body as Work
  const step = tasks.find((t) => !t.done && !t.needsCheck)!
  for (const [done, word] of [[true, 'finished'], [false, 'reopened']] as const) {
    await contractor.send('PATCH', `${at}/tasks/${step.id}`, { done })
    assert.equal(say('en', (await alerts(owner))[0]!.msg!.title), `Imran Ali ${word}: ${step.title}`)
  }
})

test('an answered question goes back to whoever asked', async () => {
  const id = randomUUID()
  await owner.send('POST', `${at}/requests`, { id, kind: 'QUESTION', title: 'Which cement?' })
  const mine = async (b: typeof owner) => (await waiting(b)).filter((w) => w.startsWith('Which cement?'))
  assert.deepEqual([(await mine(owner)).length, (await mine(contractor)).length, (await mine(inspector)).length], [0, 1, 1])
  await contractor.send('POST', `${at}/requests/${id}/messages`, { id: randomUUID(), body: 'Lucky' })
  assert.deepEqual([await mine(owner), await mine(contractor), await mine(inspector)], [['Which cement? | Imran Ali replied'], [], []])
  await owner.send('POST', `${at}/requests/${id}/messages`, { id: randomUUID(), body: 'How many bags?' })
  assert.deepEqual([(await mine(owner)).length, (await mine(contractor)).length], [0, 1])
})

test('the owner is told when nobody can check the work, until they say they don’t want that', async () => {
  const id = randomUUID()
  await owner.send('POST', '/houses', { id, widthFt: 35, depthFt: 65, floors: 2, city: 'Lahore' })
  const { tasks } = (await owner.send('GET', `/houses/${id}/work`)).body as Work
  const nudge = async () => ((await owner.send('GET', `/houses/${id}/home`)).body as HomeFeed).waiting.find((w) => w.key === 'inspector')
  assert.equal(await nudge(), undefined, 'nothing to check yet')
  await owner.send('PATCH', `/houses/${id}`, { selfRun: true })
  await owner.send('PATCH', `/houses/${id}/tasks/${tasks.find((t) => t.title === 'Footings')!.id}`, { done: true })
  assert.equal(((await nudge())!.detail as Msg).p!.n, 1)
  assert.equal((await owner.send('PATCH', `/houses/${id}`, { skipInspector: true })).body.skipInspector, true)
  assert.equal(await nudge(), undefined)
})
