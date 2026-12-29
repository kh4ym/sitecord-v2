// The parts NestJS and TypeORM are responsible for: guards, DTOs, one error shape, entities and transactions.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { boot } from './helpers.ts'

const { app, browser, db, stop } = await boot()
after(stop)
const { DataSource } = await import('typeorm')
const { User } = await import('../src/users/user.entity.ts')
const { sqlIn } = await import('../src/db/data-source.ts')
const typeorm = app.get(DataSource)

const owner = browser()
await owner.send('POST', '/auth/demo/owner')

test('the guard, the DTO and an unknown address all answer in the same shape', async () => {
  assert.deepEqual(await browser().send('GET', '/notifications'), { status: 401, body: { code: 'UNAUTHORIZED', message: 'Sign in to continue' } })
  // Who is asking is settled before what they sent is looked at.
  assert.equal((await browser().send('POST', '/notifications/read', { id: 'x' })).status, 401)
  assert.deepEqual(await owner.send('POST', '/notifications/read', { id: 'x' }), { status: 400, body: { code: 'VALIDATION', message: 'Check the highlighted fields', fields: { id: 'Not found' } } })
  assert.deepEqual(await owner.send('GET', '/nothing-here'), { status: 404, body: { code: 'NOT_FOUND', message: 'Not found' } })
})

test('one notification can be marked as read, and never someone else’s', async () => {
  const { id: me } = (await owner.send('GET', '/auth/me')).body
  const add = async () => (await db.q("INSERT INTO notifications (user_id, title) VALUES ($1, 'Hello') RETURNING id", [me]))[0]!.id as string
  const [first] = [await add(), await add()]
  const unread = async () => (await owner.send('GET', '/notifications')).body.unread as number
  const before = await unread()
  const other = browser()
  await other.send('POST', '/auth/demo/contractor')
  assert.equal((await other.send('POST', '/notifications/read', { id: first })).status, 204)
  assert.equal(await unread(), before)
  assert.equal((await owner.send('POST', '/notifications/read', { id: first })).status, 204)
  assert.equal(await unread(), before - 1)
  await owner.send('POST', '/notifications/read')
  assert.equal(await unread(), 0)
})

test('every table has an entity, and they agree on every column', async () => {
  const real = await db.q('SELECT table_name, column_name, is_nullable, data_type FROM information_schema.columns WHERE table_schema = current_schema()')
  const inTypeorm = typeorm.entityMetadatas.flatMap((e) => e.columns.map((c) => `${e.tableName}.${c.databaseName} ${c.isArray ? 'ARRAY' : typeorm.driver.normalizeType(c)} ${c.isNullable ? 'can be empty' : 'required'}`))
  const inDatabase = real.filter((r) => r.table_name !== 'schema_migrations').map((r) => `${r.table_name}.${r.column_name} ${r.data_type} ${r.is_nullable === 'YES' ? 'can be empty' : 'required'}`)
  assert.deepEqual(inTypeorm.sort(), inDatabase.sort())
})

test('every link between entities is a foreign key, with the same rule for deleting', async () => {
  const real = await db.q(`SELECT c.conrelid::regclass::text AS "from", a.attname AS col, c.confrelid::regclass::text AS "to", c.confdeltype = 'c' AS cascades
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1] WHERE c.contype = 'f'`)
  const inTypeorm = typeorm.entityMetadatas.flatMap((e) => e.foreignKeys.map((k) => `${e.tableName}.${k.columnNames[0]} -> ${k.referencedEntityMetadata.tableName}${k.onDelete === 'CASCADE' ? ' cascades' : ''}`))
  assert.deepEqual(inTypeorm.sort(), real.map((r) => `${r.from}.${r.col} -> ${r.to}${r.cascades ? ' cascades' : ''}`).sort())
})

test('big numbers from the database reach the app as the web app expects them', async () => {
  const { id: house } = (await owner.send('GET', '/houses')).body.find((h: { name: string }) => h.name.startsWith('DHA'))
  const { recent } = (await owner.send('GET', `/houses/${house}/home`)).body
  assert.equal(typeof recent[0].id, 'string')
  const money = (await owner.send('GET', `/houses/${house}/money`)).body
  assert.deepEqual([money.budgetPaisa, money.approvedPaisa, money.costs[0].amountPaisa].map((n) => typeof n), ['number', 'number', 'number'])
  assert.match(money.costs[0].spentOn, /^\d{4}-\d\d-\d\d$/)
})

test('relations load, and a password hash never comes along unasked', async () => {
  const user = await typeorm.getRepository(User).findOneOrFail({ where: { name: (await owner.send('GET', '/auth/me')).body.name }, relations: { notifications: true } })
  assert.ok(user.notifications.length > 0)
  assert.ok(!('passwordHash' in user))
})

test('a failed transaction leaves nothing behind, in TypeORM or in plain SQL beside it', async () => {
  const email = `${randomUUID()}@example.test`
  const saving = typeorm.transaction(async (tx) => {
    await tx.insert(User, { email, name: 'Half', passwordHash: 'x' })
    const [seen] = await sqlIn(tx)('UPDATE users SET name = $2 WHERE email = $1 RETURNING name', [email, 'Whole'])
    assert.equal(seen!.name, 'Whole')
    throw new Error('stop here')
  })
  await assert.rejects(saving, /stop here/)
  assert.equal(await typeorm.getRepository(User).countBy({ email }), 0)
  assert.equal((await db.q('SELECT 1 AS one'))[0]!.one, 1)
})

test('many requests at once all finish', async () => {
  const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => owner.send(...((i % 2 ? ['GET', '/notifications'] : ['POST', '/notifications/read']) as [string, string]))))
  assert.ok(answers.every((a) => a.status < 300))
})
