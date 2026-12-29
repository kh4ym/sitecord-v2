import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { boot } from './helpers.ts'

const { app, browser, db, stop } = await boot()
after(stop)
const { isPushService } = await import('../src/live/push-services.ts')
const { PushService } = await import('../src/live/push.service.ts')

const sent: { endpoint: string; payload: { title: string; body: string | null; link: string | null; lang: string } }[] = []
let failWith: number | null = null
app.get(PushService).send = async (d, payload) => {
  sent.push({ endpoint: d.endpoint, payload: JSON.parse(payload) })
  if (failWith) throw Object.assign(new Error('refused'), { statusCode: failWith })
}
const arrive = async (n: number) => {
  for (let i = 0; i < 100 && sent.length < n; i++) await new Promise((ok) => setTimeout(ok, 10))
  return sent.length
}
const device = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } })
const as = async (key: string) => {
  const b = browser()
  await b.send('POST', `/auth/demo/${key}`)
  return b
}
const owner = await as('owner')
const contractor = await as('contractor')
const at = `/houses/${(await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA')).id}`
const addCost = async () => {
  const photo = (await contractor.photo(at.split('/')[2]!)).body.id
  return contractor.send('POST', `${at}/costs`, { id: randomUUID(), what: 'Cement', category: 'MATERIALS', amountPaisa: 12_345_00, spentOn: '2026-12-20', photoIds: [photo] })
}

test('an alert reaches the device in its owner’s language, without the amount', async () => {
  assert.equal((await owner.send('GET', '/push')).body.key.length, 87)
  assert.equal((await owner.send('GET', '/push')).body.key, (await contractor.send('GET', '/push')).body.key, 'the key never changes')
  assert.equal((await owner.send('PUT', '/push', device('phone'))).status, 204)
  assert.equal((await owner.send('PATCH', '/auth/me', { language: 'ur' })).status, 204)
  assert.equal((await owner.send('GET', '/auth/me')).body.language, 'ur')
  assert.equal((await addCost()).status, 201)
  assert.equal(await arrive(1), 1)
  const { payload } = sent[0]!
  assert.equal(payload.title, 'ایک خرچ آپ کی منظوری چاہتا ہے')
  assert.match(payload.body!, /Cement/)
  assert.equal(payload.link, `/h/${at.split('/')[2]}/money`)
  assert.ok(!/12,?345/.test(JSON.stringify(payload)))
})

test('a device that has gone is forgotten; a passing fault is not', async () => {
  const devices = async () => (await db.q('SELECT 1 FROM push_devices')).length
  failWith = 500
  await addCost()
  await arrive(2)
  assert.equal(await devices(), 1)
  failWith = 410
  await addCost()
  await arrive(3)
  await new Promise((ok) => setTimeout(ok, 50))
  assert.equal(await devices(), 0)
  failWith = null
})

test('signing out stops alerts on that device', async () => {
  await owner.send('PUT', '/push', device('laptop'))
  await owner.send('POST', '/auth/logout')
  assert.equal((await db.q('SELECT 1 FROM push_devices')).length, 0)
  const before = sent.length
  await addCost()
  await new Promise((ok) => setTimeout(ok, 80))
  assert.equal(sent.length, before)
})

test('alerts only go to real push services', async () => {
  const b = await as('rep')
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.test/x', 'https://fcm.googleapis.com.evil.test/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8443/x']) {
    assert.ok(!isPushService(endpoint), endpoint)
    assert.equal((await b.send('PUT', '/push', { ...device('x'), endpoint })).status, 400)
  }
  assert.ok(isPushService('https://web.push.apple.com/abc'))
  assert.equal((await browser().send('PUT', '/push', device('x'))).status, 401)
})
