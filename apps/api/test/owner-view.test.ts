// An owner follows the work. They report it only when nobody else does.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import type { HomeFeed, Join, Task, Work } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
const join = async (name: string) => {
  const b = browser()
  const { body } = await b.send('POST', '/auth/register', { name, email: `${name.toLowerCase()}@example.test`, password: 'long enough words' })
  return Object.assign(b, { id: body.id as string })
}
const [owner, builder, friend] = [await join('Owner'), await join('Builder'), await join('Friend')]
type Person = typeof owner
const newHouse = async (b: Person, more: object = {}) => {
  const id = randomUUID()
  assert.equal((await b.send('POST', '/houses', { id, widthFt: 35, depthFt: 65, floors: 2, city: 'Lahore', ...more })).status, 201)
  return `/houses/${id}`
}
const work = async (b: Person, at: string): Promise<Work> => (await b.send('GET', `${at}/work`)).body
const letIn = async (b: Person, at: string, role: string) => {
  const { token } = (await owner.send('POST', `${at}/invites`, { role })).body
  await b.send('POST', `/invites/${token}/join`)
  const [asked] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  assert.equal((await owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true })).status, 204)
}
/** Every way of changing the progress, and the answer each one gets. */
const tries = async (b: Person, at: string, step: Task) => [
  (await b.send('PATCH', `${at}/tasks/${step.id}`, { done: true })).status,
  (await b.send('PATCH', `${at}/tasks/${step.id}`, { done: false })).status,
  (await b.send('POST', `${at}/updates`, { id: randomUUID(), body: 'Done', taskIds: [step.id] })).status,
  (await b.send('POST', `${at}/tasks`, { id: randomUUID(), stage: 'roof', title: 'Solar panels' })).status,
]
const NO = [403, 403, 403, 403]
const YES = [204, 204, 201, 201]

test('an owner reports the work only after choosing to, and stops when a contractor joins', async () => {
  const at = await newHouse(owner)
  const step = (await work(owner, at)).tasks[0]!
  assert.deepEqual(await tries(owner, at, step), NO, 'nobody has chosen yet')
  assert.equal((await owner.send('PATCH', at, { selfRun: true })).body.selfRun, true)
  assert.deepEqual(await tries(owner, at, step), YES)

  await letIn(builder, at, 'CONTRACTOR')
  assert.equal((await owner.send('GET', at)).body.selfRun, false)
  const after = await work(owner, at)
  assert.equal(after.tasks.find((t) => t.id === step.id)!.done, true, 'what was ticked stays')
  assert.ok(after.updates.every((u) => !u.changeable))
  assert.deepEqual(await tries(owner, at, after.tasks[1]!), NO)
  assert.deepEqual(await tries(builder, at, after.tasks[1]!), YES)
  assert.equal((await owner.send('PATCH', at, { selfRun: true })).status, 409, 'not while a contractor is here')

  await owner.send('DELETE', `${at}/members/${builder.id}`)
  assert.deepEqual(await tries(owner, at, after.tasks[2]!), NO, 'they are asked again rather than switched back')
  assert.equal((await owner.send('PATCH', at, { selfRun: true })).status, 200)
})

test('the starting point can be set once, but not moved while a contractor reports the progress', async () => {
  const at = await newHouse(owner)
  await letIn(builder, at, 'CONTRACTOR')
  assert.equal((await owner.send('PATCH', at, { startStage: 1 })).body.stageIndex, 1)
  assert.equal((await owner.send('PATCH', at, { startStage: 4 })).status, 409)
  assert.equal((await owner.send('GET', at)).body.stageIndex, 1)
  assert.equal((await owner.send('PATCH', at, { area: 'DHA' })).status, 200, 'other details can still change')
})

test('a contractor cannot remove a step, and the owner hears about one they add', async () => {
  const at = await newHouse(owner)
  await letIn(builder, at, 'CONTRACTOR')
  const added = { id: randomUUID(), stage: 'roof', title: 'Water tank' }
  await builder.send('POST', `${at}/tasks`, added)
  assert.equal((await owner.send('GET', '/notifications')).body.items[0].title, 'Builder added a step: Water tank')
  assert.equal((await builder.send('DELETE', `${at}/tasks/${added.id}`)).status, 403)
  assert.equal((await owner.send('DELETE', `${at}/tasks/${added.id}`)).status, 204)
})

test('a fix is for whoever does the work, and an inspection has a date', async () => {
  const at = await newHouse(owner)
  await letIn(builder, at, 'CONTRACTOR')
  await letIn(friend, at, 'INSPECTOR')
  const step = (await work(owner, at)).tasks.find((t) => t.needsCheck)!
  const seen = async () => (await work(owner, at)).tasks.find((t) => t.id === step.id)!
  await builder.send('PATCH', `${at}/tasks/${step.id}`, { done: true })
  await friend.send('POST', `${at}/tasks/${step.id}/check`, { passed: false, note: 'Too shallow' })
  assert.ok((await seen()).checkedAt)
  const waiting = async (b: Person) => ((await b.send('GET', `${at}/home`)).body as HomeFeed).waiting.filter((w) => w.key === step.id).length
  assert.deepEqual([await waiting(owner), await waiting(builder)], [0, 1])
  await builder.send('PATCH', `${at}/tasks/${step.id}`, { done: true })
  assert.equal((await seen()).checkedAt, null, 'finished again, so not checked yet')
})

test('a contractor setting a house up works on it until it is handed over, then the owner follows', async () => {
  const at = await newHouse(builder, { forClient: true })
  const step = (await work(builder, at)).tasks[0]!
  assert.deepEqual(await tries(builder, at, step), YES)
  const { token } = (await builder.send('POST', `${at}/invites`, { role: 'OWNER' })).body
  await owner.send('POST', `/invites/${token}/join`)
  const [asked] = (await builder.send('GET', `${at}/joins`)).body as Join[]
  assert.equal((await builder.send('POST', `/joins/${asked!.id}/answer`, { accept: true, role: 'OWNER', stayAs: 'CONTRACTOR' })).status, 204)
  assert.deepEqual(await tries(owner, at, step), NO)
})

test('owners who already report their own work keep doing so after the update', async () => {
  const [mine, quiet, hired] = [await newHouse(owner), await newHouse(owner), await newHouse(owner)]
  for (const at of [mine, hired]) {
    await owner.send('PATCH', at, { selfRun: true })
    await owner.send('PATCH', `${at}/tasks/${(await work(owner, at)).tasks[0]!.id}`, { done: true })
  }
  await letIn(builder, hired, 'CONTRACTOR')
  await db.q('UPDATE houses SET self_run = false')
  const sql = readFileSync(path.resolve(import.meta.dirname, '../../src/db/migrations/006_owner_view.sql'), 'utf8')
  await db.q(sql.split('--;;').find((s) => s.includes('UPDATE houses'))!)
  const now = async (at: string) => (await owner.send('GET', at)).body.selfRun
  assert.deepEqual([await now(mine), await now(quiet), await now(hired)], [true, false, false])
})
