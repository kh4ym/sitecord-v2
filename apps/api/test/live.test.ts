import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
const { notify } = await import('../src/realtime/notify.ts')

test('a notification reaches an open app straight away, and only its owner', async () => {
  const owner = browser()
  const contractor = browser()
  const { body: ownerUser } = await owner.send('POST', '/auth/demo/owner')
  const { body: contractorUser } = await contractor.send('POST', '/auth/demo/contractor')
  const ownerLive = await owner.live()
  const contractorLive = await contractor.live()

  const start = performance.now()
  await db.tx((q) => notify(q, [ownerUser.id], { title: 'For the owner' }))
  const got = await ownerLive.next()
  assert.ok(performance.now() - start < 1000, 'arrives within a second')
  assert.equal(got?.type === 'notification' && got.notification.title, 'For the owner')

  await db.tx((q) => notify(q, [contractorUser.id], { title: 'For the contractor' }))
  const other = await contractorLive.next()
  assert.equal(other?.type === 'notification' && other.notification.title, 'For the contractor')
  ownerLive.close()
  contractorLive.close()
})

test('nothing is sent when the change fails', async () => {
  const b = browser()
  const { body: user } = await b.send('POST', '/auth/demo/rep')
  const live = await b.live()
  await assert.rejects(
    db.tx(async (q) => {
      await notify(q, [user.id], { title: 'Never saved' })
      throw new Error('undo')
    }),
  )
  await db.tx((q) => notify(q, [user.id], { title: 'Saved' }))
  const got = await live.next()
  assert.equal(got?.type === 'notification' && got.notification.title, 'Saved')
  live.close()
})

test('a new sign-in alerts your other devices; reading clears the count everywhere', async () => {
  const phone = browser()
  await phone.send('POST', '/auth/demo/inspector')
  const live = await phone.live()
  await browser().send('POST', '/auth/demo/inspector')
  const got = await live.next()
  assert.match(got?.type === 'notification' ? got.notification.title : '', /New sign-in/)
  assert.equal((await phone.send('GET', '/notifications')).body.unread, 1)
  await phone.send('POST', '/notifications/read')
  assert.equal((await live.next())?.type, 'notifications.read')
  assert.equal((await phone.send('GET', '/notifications')).body.unread, 0)
  await phone.send('POST', '/auth/logout')
  assert.equal(await live.next(), null, 'signing out closes the live connection')
})

test('the live stream needs a sign-in', async () => {
  assert.equal((await browser().send('GET', '/stream')).status, 401)
})
