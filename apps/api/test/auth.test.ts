import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { boot } from './helpers.ts'

const { browser, db, stop } = await boot()
after(stop)
const person = { name: 'Test Person', email: 'Person@Example.com', password: 'a-long-password' }

test('register, sign out and sign in again', async () => {
  const b = browser()
  assert.equal((await b.send('POST', '/auth/register', person)).status, 201)
  assert.equal((await b.send('GET', '/auth/me')).body.email, 'person@example.com')
  assert.equal((await b.send('POST', '/auth/logout')).status, 204)
  assert.equal((await b.send('GET', '/auth/me')).body, null)
  assert.equal((await b.send('POST', '/auth/login', { email: person.email, password: 'wrong' })).status, 401)
  assert.equal((await b.send('POST', '/auth/login', { email: 'nobody@example.com', password: 'wrong' })).status, 401)
  assert.equal((await b.send('POST', '/auth/login', person)).status, 200)
})

test('an email can only register once, and bad input names the field', async () => {
  const b = browser()
  const again = await b.send('POST', '/auth/register', person)
  assert.equal(again.status, 409)
  assert.ok(again.body.fields.email)
  const bad = await b.send('POST', '/auth/register', { name: 'X', email: 'nope', password: 'short' })
  assert.equal(bad.status, 400)
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['email', 'name', 'password'])
})

test('neither passwords nor session tokens are stored', async () => {
  const [u] = await db.q('SELECT password_hash FROM users WHERE email = $1', ['person@example.com'])
  assert.ok(!u!.password_hash.includes(person.password))
  const [s] = await db.q('SELECT token_hash FROM sessions LIMIT 1')
  assert.match(s!.token_hash, /^[0-9a-f]{64}$/)
})

test('changes sent from another website are refused', async () => {
  const res = await browser().send('POST', '/auth/login', person, { origin: 'https://evil.example' })
  assert.equal(res.status, 403)
})
