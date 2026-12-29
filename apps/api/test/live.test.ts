import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { Msg } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { app, browser, stop } = await boot()
after(stop)
const hello = (name: string): Msg => ({ t: 'Welcome to SiteCord, {name}', p: { name } })
const { DataSource } = await import('typeorm')
const { NotificationsService } = await import('../src/notifications/notifications.service.ts')
const typeorm = app.get(DataSource)
const notifications = app.get(NotificationsService)

test('a notification reaches an open app straight away, and only its owner', async () => {
  const owner = browser()
  const contractor = browser()
  const { body: ownerUser } = await owner.send('POST', '/auth/demo/owner')
  const { body: contractorUser } = await contractor.send('POST', '/auth/demo/contractor')
  const ownerLive = await owner.live()
  const contractorLive = await contractor.live()

  const start = performance.now()
  await typeorm.transaction((tx) => notifications.send(tx, [ownerUser.id], { title: hello('owner') }))
  const got = await ownerLive.next()
  assert.ok(performance.now() - start < 1000, 'arrives within a second')
  assert.equal(got?.type === 'notification' && got.notification.title, 'Welcome to SiteCord, owner')

  await typeorm.transaction((tx) => notifications.send(tx, [contractorUser.id], { title: hello('contractor') }))
  const other = await contractorLive.next()
  assert.equal(other?.type === 'notification' && other.notification.title, 'Welcome to SiteCord, contractor')
  ownerLive.close()
  contractorLive.close()
})

test('nothing is sent when the change fails', async () => {
  const b = browser()
  const { body: user } = await b.send('POST', '/auth/demo/rep')
  const live = await b.live()
  await assert.rejects(
    typeorm.transaction(async (tx) => {
      await notifications.send(tx, [user.id], { title: hello('nobody') })
      throw new Error('undo')
    }),
  )
  await typeorm.transaction((tx) => notifications.send(tx, [user.id], { title: hello('rep') }))
  const got = await live.next()
  assert.equal(got?.type === 'notification' && got.notification.title, 'Welcome to SiteCord, rep')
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
