// Several contractors on one house: each reports their own work, and nobody else's.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { TRADES, WORKS, stageKeys, tasksFor, titleOf, workOf, type HomeFeed, type House, type Join, type Skill, type Trade, type Work } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
let n = 0
const join = async (name: string) => {
  const b = browser()
  // Added directly, because a test file opens more accounts than one address may.
  const { id } = (await db.q("INSERT INTO users (email, name, password_hash) SELECT $1, $2, password_hash FROM users LIMIT 1 RETURNING id", [`${++n}@example.test`, name]))[0]!
  const token = randomUUID()
  const { createHash } = await import('node:crypto')
  await db.q("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')", [createHash('sha256').update(token).digest('hex'), id])
  const send: typeof b.send = (method, url, body, headers = {}) => b.send(method, url, body, { cookie: `sitecord=${token}`, ...headers })
  return { ...b, send, id: id as string }
}
const owner = await join('Owner')
type Person = typeof owner
const newHouse = async () => {
  const id = randomUUID()
  await owner.send('POST', '/houses', { id, widthFt: 35, depthFt: 65, floors: 2, city: 'Lahore' })
  return `/houses/${id}`
}
const hire = async (at: string, name: string, trade: Trade, scopes?: Skill[]) => {
  const b = await join(name)
  const { token } = (await owner.send('POST', `${at}/invites`, { role: 'CONTRACTOR', trade, scopes })).body
  assert.equal((await b.send('POST', `/invites/${token}/join`)).status, 201)
  const [asked] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  assert.equal(asked!.trade, trade)
  assert.equal((await owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true, role: 'CONTRACTOR', trade })).status, 204)
  return b
}
const work = async (b: Person, at: string): Promise<Work> => (await b.send('GET', `${at}/work`)).body
const seen = async (b: Person, at: string): Promise<House> => (await b.send('GET', at)).body
const stepOf = async (at: string, trade: Skill) => (await work(owner, at)).tasks.find((t) => t.trade === trade && !t.done)!
const tick = async (b: Person, at: string, trade: Skill) => (await b.send('PATCH', `${at}/tasks/${(await stepOf(at, trade)).id}`, { done: true })).status

test('there are twelve trades, and every standard step belongs to one', () => {
  assert.equal(TRADES.length, 12)
  assert.equal(new Set(TRADES.map((trade) => titleOf({ role: 'CONTRACTOR', trade }))).size, 12)
  assert.ok(tasksFor(3).every((t) => WORKS.includes(t.trade)))
  assert.deepEqual(workOf({ role: 'SUPERVISOR', trade: 'PAINT' }), { trade: null, scopes: null })
  assert.deepEqual(workOf({ role: 'CONTRACTOR', trade: 'PAINT', scopes: ['GREY'] }), { trade: 'PAINT', scopes: null })
  assert.equal(workOf({ role: 'CONTRACTOR', trade: 'OVERALL', scopes: [...WORKS] }).scopes, null, 'choosing everything is the same as not choosing')
})

test('someone hired for one trade sees and reports only that', async () => {
  const at = await newHouse()
  const overall = await hire(at, 'Imran', 'OVERALL')
  const painter = await hire(at, 'Pervaiz', 'PAINT')
  assert.deepEqual((await seen(painter, at)).trades, ['PAINT'])
  assert.ok((await work(painter, at)).tasks.every((t) => t.trade === 'PAINT'))
  assert.deepEqual([await tick(painter, at, 'GREY'), await tick(painter, at, 'PAINT')], [403, 204])
  assert.equal(await tick(overall, at, 'GREY'), 204, 'the overall contractor still covers the rest')

  const grey = await stepOf(at, 'GREY')
  const post = (b: Person, body: object) => b.send('POST', `${at}/updates`, { id: randomUUID(), body: 'News', ...body })
  assert.equal((await post(painter, { taskIds: [grey.id] })).status, 403, 'not through an update either')
  assert.equal((await stepOf(at, 'GREY')).id, grey.id)
  assert.equal((await work(owner, at)).updates.length, 0, 'and nothing of it is kept')
  assert.equal((await painter.send('POST', `${at}/tasks`, { id: randomUUID(), stage: 'roof', title: 'More steel', trade: 'GREY' })).status, 403)
  assert.equal((await painter.send('POST', `${at}/tasks`, { id: randomUUID(), stage: 'finishing', title: 'Second coat', trade: 'PAINT' })).status, 201)

  await post(painter, { body: 'First coat', trade: 'GREY' })
  await post(overall, { body: 'Water is off tomorrow' })
  await post(overall, { body: 'Steel arrived', trade: 'GREY' })
  const words = async (b: Person) => (await work(b, at)).updates.map((u) => [u.body, u.trade]).sort()
  assert.deepEqual(await words(painter), [['First coat', 'PAINT'], ['Water is off tomorrow', null]], 'their own work and general news')
  assert.equal((await words(owner)).length, 3)
})

test('the owner can divide the work, and keeps what nobody was hired for', async () => {
  const at = await newHouse()
  const overall = await hire(at, 'Imran', 'OVERALL', WORKS.filter((w) => w !== 'WOODWORK'))
  assert.deepEqual((await seen(owner, at)).trades, ['WOODWORK'])
  assert.deepEqual([await tick(owner, at, 'WOODWORK'), await tick(owner, at, 'GREY'), await tick(overall, at, 'GREY'), await tick(overall, at, 'ARCHITECT')], [204, 403, 204, 204])
  await owner.send('POST', `${at}/tasks`, { id: randomUUID(), stage: 'finishing', title: 'Wardrobes', trade: 'WOODWORK' })
  assert.equal(await tick(overall, at, 'WOODWORK'), 403, 'kept in-house')
  assert.ok((await work(overall, at)).tasks.some((t) => t.trade === 'WOODWORK'), 'but they oversee the whole site')

  const carpenter = await hire(at, 'Waqas', 'WOODWORK')
  assert.deepEqual((await seen(owner, at)).trades, [], 'now someone does it')
  assert.equal(await tick(carpenter, at, 'WOODWORK'), 204)
  assert.equal((await owner.send('PATCH', at, { selfRun: true })).status, 409, 'nothing is left to run')
  await owner.send('DELETE', `${at}/members/${carpenter.id}`)
  assert.deepEqual((await seen(owner, at)).trades, ['WOODWORK'], 'it comes back when they leave')
})

test('hiring for one trade leaves the rest with an owner who runs the work', async () => {
  const at = await newHouse()
  await owner.send('PATCH', at, { selfRun: true })
  await hire(at, 'Bijli', 'ELECTRICAL')
  assert.deepEqual([await tick(owner, at, 'GREY'), await tick(owner, at, 'ELECTRICAL')], [204, 403])
  await hire(at, 'Imran', 'OVERALL')
  assert.equal(await tick(owner, at, 'GREY'), 403)
})

test('hiring for new work adds its steps once', async () => {
  const at = await newHouse()
  const count = async (trade: Skill) => (await work(owner, at)).tasks.filter((t) => t.trade === trade).length
  const before = (await work(owner, at)).tasks.length
  assert.equal(await count('LANDSCAPE'), 0)
  await hire(at, 'Mali', 'LANDSCAPE')
  await hire(at, 'Another', 'LANDSCAPE')
  assert.equal(await count('LANDSCAPE'), 2)
  await hire(at, 'Pervaiz', 'PAINT')
  assert.equal((await work(owner, at)).tasks.length, before + 2, 'paint already had a step')
  assert.ok((await work(owner, at)).tasks.every((t) => stageKeys(2).includes(t.stage)))
})

test('the owner can change what a contractor does, and nobody else can', async () => {
  const at = await newHouse()
  const overall = await hire(at, 'Imran', 'OVERALL')
  const change = (b: Person, who: Person, body: object) => b.send('PATCH', `${at}/members/${who.id}`, body)
  assert.equal((await change(overall, overall, { trade: 'PAINT' })).status, 403)
  assert.equal((await change(owner, owner, { trade: 'PAINT' })).status, 404)
  assert.equal((await change(owner, overall, { trade: 'OVERALL', scopes: [] })).status, 400)
  assert.equal((await change(owner, overall, { trade: 'OVERALL', scopes: ['GREY', 'PAINT'] })).status, 204)
  assert.deepEqual((await seen(overall, at)).trades, ['GREY', 'PAINT'])
  assert.equal((await seen(owner, at)).trades.length, 9)
  assert.equal((await overall.send('GET', '/notifications')).body.items[0].title, 'Owner changed what Imran does: overall contractor')
  assert.equal((await change(owner, overall, { trade: 'OVERALL' })).status, 204)
  assert.deepEqual((await seen(owner, at)).trades, [])
})

test('a fix goes to whoever does that work', async () => {
  const at = await newHouse()
  const plumber = await hire(at, 'Nal', 'PLUMBING')
  const painter = await hire(at, 'Pervaiz', 'PAINT')
  const inspector = await join('Sana')
  const { token } = (await owner.send('POST', `${at}/invites`, { role: 'INSPECTOR', trade: 'PAINT' })).body
  await inspector.send('POST', `/invites/${token}/join`)
  const [asked] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  assert.equal(asked!.trade, null, 'only contractors have a trade')
  await owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true })
  const pipes = await stepOf(at, 'PLUMBING')
  await plumber.send('PATCH', `${at}/tasks/${pipes.id}`, { done: true })
  assert.equal((await inspector.send('POST', `${at}/tasks/${pipes.id}/check`, { passed: false, note: 'It leaks' })).status, 204)
  const told = async (b: Person) => [(await b.send('GET', '/notifications')).body.items.some((x: { title: string }) => x.title.startsWith('Needs fixing')), ((await b.send('GET', `${at}/home`)).body as HomeFeed).waiting.some((w) => w.key === pipes.id)]
  assert.deepEqual([await told(plumber), await told(painter), await told(owner)], [[true, true], [false, false], [true, false]])
})

test('a link for one trade is not reused for another, and a changed request is noticed', async () => {
  const at = await newHouse()
  const link = async (body: object) => (await owner.send('POST', `${at}/invites`, { role: 'CONTRACTOR', ...body })).body.token
  const [all, again, some, paint] = [await link({}), await link({ trade: 'OVERALL' }), await link({ trade: 'OVERALL', scopes: ['GREY'] }), await link({ trade: 'PAINT' })]
  assert.equal(all, again)
  assert.equal(new Set([all, some, paint]).size, 3)
  const b = await join('Switcher')
  assert.equal((await b.send('GET', `/invites/${paint}`)).body.trade, 'PAINT')
  await b.send('POST', `/invites/${paint}/join`)
  await b.send('POST', `/invites/${all}/join`)
  const [asked] = (await owner.send('GET', `${at}/joins`)).body as Join[]
  assert.equal(asked!.trade, 'OVERALL')
  assert.equal((await owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true, role: 'CONTRACTOR', trade: 'PAINT' })).status, 409, 'the owner was looking at a painter')
  await b.send('POST', `/invites/${some}/join`)
  const say = (scopes: Skill[] | null) => owner.send('POST', `/joins/${asked!.id}/answer`, { accept: true, role: 'CONTRACTOR', trade: 'OVERALL', scopes })
  assert.equal((await say(null)).status, 409, 'the owner was looking at someone doing everything')
  assert.equal((await say(['GREY'])).status, 204)
  assert.deepEqual((await seen(b, at)).trades, ['GREY'])
})

test('steps from before trades are sorted into them', async () => {
  const at = await newHouse()
  const id = at.split('/').pop()
  const titles = ['Pipes and wiring in the walls', 'Solar panels', 'Marble in the hall', 'Kitchen cupboards', 'Ceiling in the lounge', 'Floor slab above (lenter)', 'Something else', 'Plant grass', 'Slide the crane out']
  for (const title of titles) await db.q("INSERT INTO tasks (house_id, stage, title, sort) VALUES ($1, 'finishing', $2, 1)", [id, title])
  const sql = readFileSync(path.resolve(import.meta.dirname, '../../src/db/migrations/008_trades.sql'), 'utf8')
  await db.q(sql.split('--;;').find((s) => s.includes('UPDATE tasks'))!)
  const now = Object.fromEntries((await work(owner, at)).tasks.map((t) => [t.title, t.trade]))
  assert.deepEqual(titles.map((t) => now[t]), ['PLUMBING', 'ELECTRICAL', 'FLOORING', 'WOODWORK', 'CEILING', 'GREY', 'GREY', 'LANDSCAPE', 'GREY'])
  assert.deepEqual([now['Paint'], now['House plan drawn (naqsha)'], now['Plaster']], ['PAINT', 'ARCHITECT', 'GREY'])
})

test('a database from before trades upgrades, and its contractors keep all the work', async () => {
  const old = new PGlite()
  const dir = path.resolve(import.meta.dirname, '../../src/db/migrations')
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  const run = async (names: string[]) => {
    for (const f of names) for (const s of readFileSync(path.join(dir, f), 'utf8').split('--;;')) await old.exec(s)
  }
  const q = async (sql: string, p: unknown[] = []) => (await old.query<Record<string, unknown>>(sql, p)).rows
  await run(files.filter((f) => f < '008'))
  const [h] = await q("INSERT INTO houses (name, city, width_ft, depth_ft, floors) VALUES ('Old', 'Lahore', 35, 65, 2) RETURNING id")
  const roles = ['OWNER', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR']
  for (const role of roles) {
    const [u] = await q("INSERT INTO users (email, name, password_hash) VALUES ($1, 'P', 'x') RETURNING id", [`${role}@example.test`])
    await q('INSERT INTO house_members (house_id, user_id, role) VALUES ($1, $2, $3)', [h!.id, u!.id, role])
    await q('INSERT INTO invites (token, house_id, role, created_by, expires_at) VALUES ($1, $2, $1, $3, now())', [role, h!.id, u!.id])
    await q("INSERT INTO joins (house_id, user_id, role, awaiting) VALUES ($1, $2, $3, 'OWNER')", [h!.id, u!.id, role])
  }
  await run(files.filter((f) => f >= '008'))
  for (const table of ['house_members', 'invites', 'joins']) {
    const now = await q(`SELECT role, trade, scopes FROM ${table}`)
    assert.deepEqual(roles.map((r) => now.find((x) => x.role === r)), roles.map((role) => ({ role, trade: role === 'CONTRACTOR' ? 'OVERALL' : null, scopes: null })), table)
  }
  await old.close()
})
