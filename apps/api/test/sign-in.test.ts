// Signing in with a code, a password link, or Google. Email goes through a real, tiny mail server; Google is played by a stand-in.
import assert from 'node:assert/strict'
import { createServer, type AddressInfo } from 'node:net'
import { after, test } from 'node:test'

interface Mail {
  to: string
  text: string
  code?: string
  link?: string
}
const inbox: Mail[] = []
let refuse = false
const smtp = createServer((s) => {
  let to = ''
  let data: string | null = null
  s.on('error', () => {})
  s.write('220 test\r\n')
  let rest = ''
  s.on('data', (chunk) => {
    const lines = (rest + chunk).split('\r\n')
    rest = lines.pop()!
    for (const line of lines) {
      if (data !== null) {
        if (line !== '.') data += line + '\n'
        else {
          // The words are quoted-printable, because of the Urdu.
          const text = Buffer.from(data.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString()
          inbox.push({ to, text, code: /Subject: (\d{6})/.exec(data)?.[1], link: /\/reset#([\w-]{43})/.exec(text)?.[1] })
          data = null
          s.write('250 ok\r\n')
        }
      } else if (/^RCPT/i.test(line)) {
        to = /<(.*)>/.exec(line)![1]!
        s.write(refuse ? '550 no\r\n' : '250 ok\r\n')
      } else if (/^DATA/i.test(line)) {
        data = ''
        s.write('354 go\r\n')
      } else if (/^QUIT/i.test(line)) s.end('221 bye\r\n')
      else s.write('250 ok\r\n')
    }
  })
})
await new Promise<void>((ok) => smtp.listen(0, '127.0.0.1', ok))
Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String((smtp.address() as AddressInfo).port), MAIL_FROM: 'SiteCord <hello@example.test>', GOOGLE_CLIENT_ID: 'our-app', GOOGLE_CLIENT_SECRET: 'secret' })

// Google's side: whatever `claims` says, for whoever brings a code.
let claims: Record<string, unknown> = {}
const real = globalThis.fetch
globalThis.fetch = async (url, init) => {
  if (String(url) !== 'https://oauth2.googleapis.com/token') return real(url, init)
  assert.ok((init!.body as URLSearchParams).get('code_verifier'))
  return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` })
}

const { boot } = await import('./helpers.ts')
const { app, browser, db, stop } = await boot()
after(async () => (await stop(), smtp.close()))
const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`
type Browser = ReturnType<typeof browser>
const PASSWORD = 'long enough words'
const mailTo = async (to: string) => {
  for (let i = 0; i < 100 && !inbox.some((m) => m.to === to); i++) await new Promise((ok) => setTimeout(ok, 20))
  const i = inbox.findIndex((m) => m.to === to)
  return i < 0 ? undefined : inbox.splice(i, 1)[0]
}
const me = async (b: Browser) => (await b.send('GET', '/auth/me')).body
const wrongFor = (code: string) => (code === '111111' ? '222222' : '111111')
const register = async (email: string) => {
  const b = browser()
  const { body } = await b.send('POST', '/auth/register', { name: 'New Person', email, password: PASSWORD })
  const { code } = (await mailTo(email))!
  assert.equal((await b.send('POST', '/auth/code', { token: body.token, code })).status, 200)
  return b
}

test('a new account exists only once its email is proved', async () => {
  const b = browser()
  const email = 'first@example.test'
  const sent = await b.send('POST', '/auth/register', { name: 'First', email, password: PASSWORD })
  assert.deepEqual(Object.keys(sent.body).sort(), ['email', 'token'])
  const mail = (await mailTo(email))!
  assert.match(mail.text, /سائن/, 'in both languages')
  assert.equal((await db.q('SELECT 1 FROM users WHERE email = $1', [email])).length, 0)
  assert.equal(await me(b), null)
  const urdu = mail.code!.replace(/\d/g, (d) => String.fromCharCode(0x6f0 + Number(d)))
  assert.equal((await b.send('POST', '/auth/code', { token: sent.body.token, code: urdu })).body.email, email, 'Urdu digits work')
  assert.equal((await me(b)).email, email)
  assert.equal((await b.send('POST', '/auth/code', { token: sent.body.token, code: mail.code })).status, 404, 'a code works once')
  const kept = JSON.stringify(await db.q('SELECT * FROM email_codes'))
  assert.ok(!kept.includes(mail.code!) && !kept.includes(sent.body.token))
})

test('the right password alone does not sign anyone in, and guessing the code ends it', async () => {
  const email = 'second@example.test'
  await register(email)
  const b = browser()
  assert.equal((await b.send('POST', '/auth/login', { email, password: 'wrong' })).status, 401)
  const { token } = (await b.send('POST', '/auth/login', { email, password: PASSWORD })).body
  const { code } = (await mailTo(email))!
  assert.equal(await me(b), null)
  assert.equal((await b.send('POST', '/auth/code', { token: 'someone-else', code })).status, 404, 'the code is useless without the browser that asked')
  assert.ok((await b.send('POST', '/auth/code', { token, code: wrongFor(code!) })).body.fields.code)
  assert.equal((await b.send('POST', '/auth/code/again', { token })).status, 429, 'not straight away')
  await db.q("UPDATE email_codes SET sent_at = now() - interval '1 minute'")
  assert.equal((await b.send('POST', '/auth/code/again', { token })).status, 204)
  const fresh = (await mailTo(email))!.code!
  for (let i = 0; i < 4; i++) await b.send('POST', '/auth/code', { token, code: wrongFor(fresh) })
  assert.equal((await b.send('POST', '/auth/code', { token, code: fresh })).status, 404, 'five wrong guesses, counted across both codes')
})

test('a code runs out after ten minutes, and one address gets only so many', async () => {
  const email = 'third@example.test'
  await register(email)
  const b = browser()
  const login = () => b.send('POST', '/auth/login', { email, password: PASSWORD })
  const { token } = (await login()).body
  const { code } = (await mailTo(email))!
  await db.q("UPDATE email_codes SET expires_at = now() - interval '1 second' WHERE email = $1", [email])
  assert.equal((await b.send('POST', '/auth/code', { token, code })).status, 404)
  await db.q("INSERT INTO email_codes (token_hash, email, code_hash, expires_at) SELECT 'x' || n, $1, 'x', now() FROM generate_series(1, 9) n", [email])
  assert.equal((await login()).status, 429)
})

test('a password link works once, signs out every device, and says nothing about who has an account', async () => {
  const email = 'fourth@example.test'
  const thief = await register(email)
  const b = browser()
  assert.deepEqual([(await b.send('POST', '/auth/forgot', { email })).status, (await b.send('POST', '/auth/forgot', { email: 'nobody@example.test' })).status], [204, 204])
  const token = (await mailTo(email))!.link!
  assert.ok(!inbox.some((m) => m.to === 'nobody@example.test'))
  assert.equal((await db.q('SELECT 1 FROM password_resets WHERE token_hash = $1', [token])).length, 0)
  assert.equal((await b.send('POST', '/auth/reset', { token: 'x'.repeat(43), password: 'another long one' })).status, 404)
  assert.equal((await b.send('POST', '/auth/reset', { token, password: 'short' })).status, 400)
  assert.equal((await b.send('POST', '/auth/reset', { token, password: 'another long one' })).body.email, email)
  assert.equal((await me(b)).email, email)
  assert.equal(await me(thief), null)
  assert.equal((await b.send('POST', '/auth/reset', { token, password: 'a third long one' })).status, 404)
  assert.equal((await browser().send('POST', '/auth/login', { email, password: PASSWORD })).status, 401)
})

test('an old password link stops working', async () => {
  const email = 'fifth@example.test'
  await register(email)
  await browser().send('POST', '/auth/forgot', { email })
  const token = (await mailTo(email))!.link!
  await db.q("UPDATE password_resets SET expires_at = now() - interval '1 second'")
  assert.equal((await browser().send('POST', '/auth/reset', { token, password: 'another long one' })).status, 404)
})

test('when email is down, nobody slips in without a code', async () => {
  refuse = true
  const b = browser()
  assert.equal((await b.send('POST', '/auth/login', { email: 'first@example.test', password: PASSWORD })).status, 502)
  assert.equal(await me(b), null)
  refuse = false
})

/** Goes to Google and back, like a browser: keeps every cookie. */
async function google(who: Record<string, unknown>, { to = '/', tamper = {} as { state?: string; noCookie?: boolean; nonce?: string } } = {}) {
  const start = await real(`${base}/auth/google?to=${encodeURIComponent(to)}`, { redirect: 'manual' })
  const asked = new URL(start.headers.get('location')!)
  assert.equal(asked.origin, 'https://accounts.google.com')
  const cookie = start.headers.getSetCookie()[0]!.split(';')[0]!
  claims = { iss: 'https://accounts.google.com', aud: 'our-app', exp: Date.now() / 1000 + 600, nonce: tamper.nonce ?? asked.searchParams.get('nonce'), email_verified: true, name: 'Google Person', ...who }
  const back = await real(`${base}/auth/google/callback?code=abc&state=${tamper.state ?? asked.searchParams.get('state')}`, { redirect: 'manual', headers: tamper.noCookie ? {} : { cookie } })
  const session = back.headers.getSetCookie().map((c) => c.split(';')[0]!).find((c) => c.startsWith('sitecord='))
  const person = session ? await (await real(`${base}/auth/me`, { headers: { cookie: session } })).json() : null
  return { to: back.headers.get('location'), person }
}

test('Google signs people in, and back in, without a code', async () => {
  const first = await google({ sub: '1', email: 'G@Example.test' }, { to: '/i/abc?x=1' })
  assert.deepEqual([first.to, first.person.email, first.person.name], ['/i/abc?x=1', 'g@example.test', 'Google Person'])
  const again = await google({ sub: '1', email: 'changed@example.test' })
  assert.equal(again.person.id, first.person.id, 'known by their Google number, even with a new email')
  assert.equal((await browser().send('POST', '/auth/login', { email: 'g@example.test', password: 'anything' })).status, 401)
  assert.equal((await google({ sub: '2', email: 'g@example.test' })).to, '/signin?google=failed', 'another Google account cannot take it over')
})

test('a forged or borrowed Google sign-in is refused', async () => {
  const who = { sub: '9', email: 'forged@example.test' }
  for (const [what, result] of [
    ['another state', await google(who, { tamper: { state: 'x' } })],
    ['started in another browser', await google(who, { tamper: { noCookie: true } })],
    ['another nonce', await google(who, { tamper: { nonce: 'x' } })],
    ['meant for another app', await google({ ...who, aud: 'their-app' })],
    ['from someone else', await google({ ...who, iss: 'https://evil.example' })],
    ['out of date', await google({ ...who, exp: 1 })],
  ] as const) assert.deepEqual([result.to, result.person], ['/signin?google=failed', null], what)
  assert.equal((await google({ ...who, email_verified: false })).to, '/signin?google=unverified')
  assert.equal((await db.q("SELECT 1 FROM users WHERE email = 'forged@example.test'")).length, 0)
})

test('after Google, people only ever land on a page of this app', async () => {
  for (const to of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)']) assert.equal((await google({ sub: '1', email: 'g@example.test' }, { to })).to, '/', to)
})

test('Google joins an account with the same email, and drops a password nobody proved was theirs', async () => {
  const proved = await register('proved@example.test')
  assert.equal((await google({ sub: '20', email: 'proved@example.test' })).person.id, (await me(proved)).id)
  assert.ok(await me(proved), 'their other device stays signed in')

  const squatter = await register('squatted@example.test')
  await db.q("UPDATE users SET verified_at = NULL WHERE email = 'squatted@example.test'")
  assert.ok((await google({ sub: '21', email: 'squatted@example.test' })).person)
  assert.equal(await me(squatter), null)
  assert.equal((await browser().send('POST', '/auth/login', { email: 'squatted@example.test', password: PASSWORD })).status, 401)
})
