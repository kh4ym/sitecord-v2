import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { formatMoney, parseLocation, parseMoney, type Task } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { browser, stop } = await boot()
after(stop)
const as = async (key: string) => {
  const b = browser()
  await b.send('POST', `/auth/demo/${key}`)
  return b
}
const plot = { city: 'Lahore', widthFt: 35, depthFt: 65, floors: 2 }

test('a house needs only a plot, floors and a city', async () => {
  const b = await as('owner')
  const id = randomUUID()
  assert.equal((await b.send('POST', '/houses', { id, ...plot })).status, 201)
  assert.equal((await b.send('POST', '/houses', { id, ...plot })).status, 201, 'sending it twice is safe')
  const { body: h } = await b.send('GET', `/houses/${id}`)
  assert.equal(h.name, '10 Marla house, Lahore')
  assert.deepEqual([h.role, h.percent, h.budgetPaisa, h.site, h.startSet, h.members.length], ['OWNER', 0, null, null, false, 1])
  assert.equal((await b.send('GET', '/houses')).body.filter((x: { id: string }) => x.id === id).length, 1)

  const stranger = await as('rep')
  assert.equal((await stranger.send('POST', '/houses', { id, ...plot })).status, 409, "someone else's id is refused")
  assert.equal((await stranger.send('GET', `/houses/${id}`)).status, 404)
  assert.equal((await browser().send('POST', '/houses', { id: randomUUID(), ...plot })).status, 401)
})

test('impossible plots are refused', async () => {
  const b = await as('owner')
  for (const bad of [{ widthFt: 10 }, { floors: 6 }, { widthFt: 25, depthFt: 150 }, { city: '' }, { widthFt: 30.5 }]) {
    const res = await b.send('POST', '/houses', { id: randomUUID(), ...plot, ...bad })
    assert.equal(res.status, 400, JSON.stringify(bad))
    assert.ok(Object.keys(res.body.fields).length)
  }
})

test('setup can be filled in one step at a time', async () => {
  const b = await as('owner')
  const id = randomUUID()
  await b.send('POST', '/houses', { id, ...plot })
  const patch = (body: unknown) => b.send('PATCH', `/houses/${id}`, body)
  assert.equal((await patch({ budgetPaisa: 1_80_00_000 * 100 })).body.budgetPaisa, 1_80_00_000 * 100)
  assert.deepEqual((await patch({ site: { lat: 31.47, lng: 74.4 } })).body.site, { lat: 31.47, lng: 74.4 })
  assert.equal((await patch({ startStage: 8 })).status, 400)
  assert.equal((await patch({ startStage: 3 })).body.stageIndex, 3)
  assert.equal((await patch({ startStage: 1 })).body.stageIndex, 1, 'a wrong starting point can be corrected')
  const tasks = async () => (await b.send('GET', `/houses/${id}/work`)).body.tasks as Task[]
  const walls = (await tasks()).find((t) => t.stage === 'floor-0' && t.title === 'Brick walls')!
  await patch({ selfRun: true })
  await b.send('PATCH', `/houses/${id}/tasks/${walls.id}`, { done: true })
  await patch({ startStage: 2 })
  await patch({ startStage: 0 })
  assert.deepEqual((await tasks()).filter((t) => t.done).map((t) => t.id), [walls.id], 'work someone ticked is never undone')
  assert.equal((await patch({ startStage: 3 })).body.stageIndex, 3)
  assert.equal((await patch({ floors: 1 })).status, 400, 'the first floor is already going up')
  assert.equal((await patch({ floors: 3 })).body.floors, 3)
  assert.equal((await patch({ site: null })).body.site, null)
  assert.equal((await patch({})).status, 400)
  assert.equal((await patch({ role: 'OWNER' })).status, 400, 'unknown fields are refused')
})

test('only the owner can change or archive a house, and the budget stays private', async () => {
  const owner = await as('owner')
  const house = (await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA'))
  assert.ok(house.budgetPaisa > 0)
  for (const key of ['contractor', 'inspector', 'rep']) {
    const b = await as(key)
    assert.equal((await b.send('PATCH', `/houses/${house.id}`, { name: 'Mine now' })).status, 403)
    assert.equal((await b.send('POST', `/houses/${house.id}/archive`)).status, 403)
    const seen = (await b.send('GET', `/houses/${house.id}`)).body.budgetPaisa
    assert.equal(seen, key === 'rep' ? house.budgetPaisa : null, key)
    assert.equal((await b.send('GET', '/houses')).body[0].budgetPaisa, seen)
  }
})

test('changes and archiving reach the team live, and archiving can be undone', async () => {
  const owner = await as('owner')
  const contractor = await as('contractor')
  const live = await contractor.live()
  const { id } = (await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA'))
  await owner.send('PATCH', `/houses/${id}`, { name: 'DHA Phase 6 house' })
  assert.deepEqual(await live.next(), { type: 'house.changed', houseId: id })
  assert.equal((await owner.send('POST', `/houses/${id}/archive`)).status, 204)
  let told = await live.next()
  while (told?.type === 'house.changed') told = await live.next()
  assert.match(told?.type === 'notification' ? told.notification.title : '', /archived/)
  assert.equal((await contractor.send('GET', `/houses/${id}`)).status, 404)
  assert.equal((await contractor.send('POST', `/houses/${id}/restore`)).status, 404)
  assert.equal((await owner.send('GET', '/houses/archived')).body.length, 1)
  assert.equal((await owner.send('POST', `/houses/${id}/restore`)).status, 204)
  assert.equal((await contractor.send('GET', `/houses/${id}`)).status, 200)
  live.close()
})

test('money and map links are read the way people write them', () => {
  assert.equal(parseMoney('1.8 crore'), 1_80_00_000 * 100)
  assert.equal(parseMoney('Rs 1,80,00,000'), 1_80_00_000 * 100)
  assert.equal(parseMoney('80 lac'), 80_00_000 * 100)
  assert.equal(parseMoney('lots'), null)
  assert.equal(formatMoney(1_79_00_000 * 100), 'Rs 1.79 crore')
  assert.equal(formatMoney(65_60_000 * 100), 'Rs 65.6 lakh')
  assert.equal(formatMoney(99_99_999 * 100), 'Rs 1 crore')
  assert.equal(formatMoney(18_500 * 100), 'Rs 18,500')
  assert.deepEqual(parseLocation('https://www.google.com/maps/place/X/@31.1,74.1,17z/data=!3d31.47!4d74.4'), { lat: 31.47, lng: 74.4 })
  assert.deepEqual(parseLocation('https://maps.google.com/?q=31.47%2C74.40'), { lat: 31.47, lng: 74.4 })
  assert.deepEqual(parseLocation('31.47, 74.40'), { lat: 31.47, lng: 74.4 })
  assert.equal(parseLocation('https://maps.app.goo.gl/abc123'), null)
  assert.equal(parseLocation('131.47, 74.40'), null)
})
