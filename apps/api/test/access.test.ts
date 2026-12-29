// Every route, tried by every kind of person. A new route fails this test until it is added here.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
const as = async (key: string) => {
  const b = browser()
  await b.send('POST', `/auth/demo/${key}`)
  return b
}
const register = async (name: string) => {
  const b = browser()
  const { body } = await b.send('POST', '/auth/register', { name, email: `${name}@example.test`, password: 'long enough words' })
  return Object.assign(b, { id: body.id as string })
}
const [owner, rep, contractor, inspector] = [await as('owner'), await as('rep'), await as('contractor'), await as('inspector')]
const supervisor = await register('supervisor')
const stranger = await register('stranger')
const house: string = (await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA')).id
await db.q("INSERT INTO house_members (house_id, user_id, role) VALUES ($1, $2, 'SUPERVISOR')", [house, supervisor.id])
const people = { rep, contractor, supervisor, inspector, owner }
type Person = keyof typeof people

const ALL: Person[] = ['owner', 'rep', 'contractor', 'supervisor', 'inspector']
const TEAM: Person[] = ['owner', 'rep', 'contractor', 'supervisor']
const id = randomUUID
/** Route, who may use it, and a body the server would accept. */
const HOUSE_ROUTES: [string, Person[], (() => unknown)?][] = [
  ['GET /houses/:houseId', ALL],
  ['GET /houses/:houseId/home', ALL],
  ['GET /houses/:houseId/work', ALL],
  ['GET /houses/:houseId/money', ['owner', 'rep', 'contractor']],
  ['GET /houses/:houseId/requests', ALL],
  ['GET /houses/:houseId/requests/:requestId', ALL],
  ['GET /houses/:houseId/joins', ['owner']],
  ['GET /houses/:houseId/photos/:photoId', ALL],
  ['POST /houses/:houseId/photos', ALL],
  ['POST /houses/:houseId/updates', TEAM, () => ({ id: id(), body: 'x' })],
  ['PATCH /houses/:houseId/updates/:updateId', TEAM, () => ({ body: 'x', workers: null })],
  ['DELETE /houses/:houseId/updates/:updateId', TEAM],
  ['PATCH /houses/:houseId/tasks/:taskId', TEAM, () => ({ done: true })],
  ['POST /houses/:houseId/tasks/:taskId/check', ['inspector'], () => ({ passed: true })],
  ['POST /houses/:houseId/tasks', ['owner'], () => ({ id: id(), stage: 'roof', title: 'Solar' })],
  ['DELETE /houses/:houseId/tasks/:taskId', ['owner']],
  ['POST /houses/:houseId/costs', ['owner', 'rep', 'contractor'], () => ({ id: id(), what: 'Sand', category: 'MATERIALS', amountPaisa: 100_00, spentOn: '2026-12-01' })],
  ['PATCH /houses/:houseId/costs/:costId', ['owner', 'rep', 'contractor'], () => ({ what: 'Sand', category: 'MATERIALS', amountPaisa: 100_00, spentOn: '2026-12-01' })],
  ['DELETE /houses/:houseId/costs/:costId', ['owner', 'rep', 'contractor']],
  ['POST /houses/:houseId/costs/:costId/decide', ['owner'], () => ({ approve: true })],
  ['POST /houses/:houseId/requests', ALL, () => ({ id: id(), kind: 'QUESTION', title: 'Why?' })],
  ['POST /houses/:houseId/requests/:requestId/messages', ALL, () => ({ id: id(), body: 'x' })],
  ['POST /houses/:houseId/requests/:requestId/close', ALL, () => ({})],
  ['POST /houses/:houseId/invites', ['owner'], () => ({ role: 'CONTRACTOR' })],
  ['POST /houses/:houseId/inspectors/:userId', ['owner'], () => ({})],
  ['DELETE /houses/:houseId/members/:userId', ['owner']],
  ['PATCH /houses/:houseId', ['owner'], () => ({ area: 'DHA' })],
  ['POST /houses/:houseId/archive', ['owner']],
]
/** About the signed-in person rather than one house. The other tests cover whose data they return. */
const OWN_ROUTES = [
  'GET /houses', 'POST /houses', 'GET /houses/archived', 'POST /houses/:houseId/restore', 'GET /stream', 'GET /notifications', 'POST /notifications/read', 'GET /push', 'PUT /push', 'DELETE /push',
  'POST /invites/:token/join', 'GET /joins', 'POST /joins/:joinId/answer', 'GET /inspectors', 'GET /me/inspector', 'PUT /me/inspector', 'PATCH /auth/me', 'POST /auth/password', 'POST /auth/logout',
]
const PUBLIC_ROUTES = ['POST /auth/register', 'POST /auth/login', 'GET /auth/demo', 'POST /auth/demo/:key', 'GET /auth/me', 'GET /invites/:token']
const BODIES: Record<string, unknown> = {
  'POST /houses': { id: id(), city: 'Lahore', widthFt: 35, depthFt: 65, floors: 2 }, 'POST /joins/:joinId/answer': { accept: true }, 'PATCH /auth/me': { language: 'en' }, 'POST /auth/password': { current: 'x', next: 'long enough words' },
  'PUT /me/inspector': { city: 'Lahore', years: 1, feePaisa: 100_00, licence: 'PEC 1', listed: false }, 'PUT /push': { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a'.repeat(20), auth: 'a'.repeat(20) } },
}
const call = (b: typeof owner, route: string, body?: unknown) => {
  const [method, url] = route.split(' ') as [string, string]
  return b.send(method, url.replace(':houseId', house).replace(/:\w+/g, () => id()), body)
}

test('this file knows every route', () => {
  const dir = path.resolve(import.meta.dirname, '../../src/routes')
  const prefix: Record<string, string> = { authRoutes: '/auth', houseRoutes: '/houses', pushRoutes: '', peopleRoutes: '' }
  const express = readdirSync(dir).flatMap((f) => [...readFileSync(path.join(dir, f), 'utf8').matchAll(/^(\w+)\.(get|post|put|patch|delete)\('([^']+)'/gm)].map(([, router, method, url]) => `${method!.toUpperCase()} ${prefix[router!] ?? '/houses/:houseId'}${url === '/' ? '' : url}`))
  // NestJS controllers say their address in @Controller() and @Get() and so on.
  const src = path.resolve(dir, '..')
  const nest = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.controller.ts')).flatMap((f) => {
    const text = readFileSync(path.join(src, f), 'utf8')
    const base = /@Controller\('([^']*)'\)/.exec(text)![1]!
    return [...text.matchAll(/@(Get|Post|Put|Patch|Delete)\((?:'([^']*)')?\)/g)].map(([, method, url]) => `${method!.toUpperCase()} /${[base, url].filter(Boolean).join('/')}`)
  })
  assert.ok(nest.length > 0)
  const found = [...express, ...nest]
  assert.deepEqual([...HOUSE_ROUTES.map(([r]) => r), ...OWN_ROUTES, ...PUBLIC_ROUTES].sort(), found.sort())
})

test('nothing private answers without signing in, or to an outsider', async () => {
  for (const [route, , body] of HOUSE_ROUTES) {
    assert.equal((await call(browser(), route, body?.())).status, 401, `${route}, signed out`)
    assert.equal((await call(stranger, route, body?.())).status, 404, `${route}, outsider`)
  }
  for (const route of OWN_ROUTES) assert.equal((await call(browser(), route, BODIES[route])).status, 401, `${route}, signed out`)
})

test('each role can do exactly what it should', async () => {
  for (const [route, allowed, body] of HOUSE_ROUTES)
    for (const [who, b] of Object.entries(people) as [Person, typeof owner][]) {
      const { status } = await call(b, route, body?.())
      assert.ok(status < 500, `${route} broke for ${who}`)
      if (allowed.includes(who)) assert.ok(status !== 403 && status !== 401, `${who} should be able to ${route}, got ${status}`)
      else assert.equal(status, 403, `${who} should not be able to ${route}`)
    }
  await owner.send('POST', `/houses/${house}/restore`)
})

test('someone removed from a house hears nothing more about it, even about their own costs', async () => {
  const cost = { id: id(), what: 'Pump', category: 'OTHER', amountPaisa: 500_00, spentOn: '2026-12-01', photoIds: [(await contractor.photo(house)).body.id] }
  assert.equal((await contractor.send('POST', `/houses/${house}/costs`, cost)).status, 201)
  const { id: contractorId } = (await contractor.send('GET', '/auth/me')).body
  await owner.send('DELETE', `/houses/${house}/members/${contractorId}`)
  const count = async () => (await contractor.send('GET', '/notifications')).body.items.length
  const before = await count()
  assert.equal((await owner.send('POST', `/houses/${house}/costs/${cost.id}/decide`, { approve: true })).status, 204)
  assert.equal(await count(), before)
})

test('changing a password needs the old one and signs out other devices', async () => {
  const phone = await register('changer')
  const laptop = browser()
  const login = { email: 'changer@example.test', password: 'long enough words' }
  await laptop.send('POST', '/auth/login', login)
  assert.ok((await phone.send('POST', '/auth/password', { current: 'wrong', next: 'a brand new one' })).body.fields.current)
  assert.equal((await phone.send('POST', '/auth/password', { current: login.password, next: 'short' })).status, 400)
  assert.equal((await phone.send('POST', '/auth/password', { current: login.password, next: 'a brand new one' })).status, 204)
  assert.equal((await phone.send('GET', '/houses')).status, 200)
  assert.equal((await laptop.send('GET', '/houses')).status, 401)
  assert.equal((await laptop.send('POST', '/auth/login', login)).status, 401)
})

test('guessing one password is stopped', async () => {
  let status = 0
  for (let i = 0; i < 21; i++) status = (await browser().send('POST', '/auth/login', { email: 'victim@example.test', password: 'guess' })).status
  assert.equal(status, 429)
})
