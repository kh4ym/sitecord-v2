// The web app checks forms with Zod before sending; the API checks them again with DTOs.
// Every field of every form is tried with a long list of odd values, and both must agree each time.
import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import * as shared from '@sitecord/shared'
import type { z } from 'zod'
import { ChangePasswordDto, CodeDto, ForgotDto, LoginDto, RegisterDto, ResetDto } from '../src/auth/auth.dto.ts'
import { DtoPipe } from '../src/common/validation.ts'
import { CreateHouseDto, UpdateHouseDto } from '../src/houses/house.dto.ts'
import { CreateCostDto, DecideCostDto, EditCostDto } from '../src/money/money.dto.ts'
import { DoingDto, InspectorProfileDto, InviteDto } from '../src/people/people.dto.ts'
import { CreateRequestDto } from '../src/requests/requests.dto.ts'
import { CheckTaskDto, CreateTaskDto, CreateUpdateDto, EditUpdateDto } from '../src/work/work.dto.ts'

const id = randomUUID()
const day = '2026-12-01'
const PAIRS: [string, z.ZodType, new () => object, Record<string, unknown>][] = [
  ['register', shared.registerSchema, RegisterDto, { name: 'Ayesha', email: 'a@b.test', password: 'long enough' }],
  ['login', shared.loginSchema, LoginDto, { email: 'a@b.test', password: 'x' }],
  ['password', shared.passwordSchema, ChangePasswordDto, { current: 'x', next: 'long enough' }],
  ['code', shared.codeSchema, CodeDto, { token: 'abc', code: '123456' }],
  ['forgotten password', shared.forgotSchema, ForgotDto, { email: 'a@b.test' }],
  ['new password', shared.resetSchema, ResetDto, { token: 'abc', password: 'long enough' }],
  ['new house', shared.createHouseSchema, CreateHouseDto, { id, name: 'Home', area: 'DHA', city: 'لاہور', widthFt: 35, depthFt: 65, floors: 2, forClient: true }],
  ['house', shared.updateHouseSchema, UpdateHouseDto, { name: 'Home', area: 'DHA', city: 'lahore', widthFt: 35, depthFt: 65, floors: 2, budgetPaisa: 1e9, site: { lat: 31, lng: 74 }, startStage: 1, setupHidden: true, skipInspector: false, selfRun: true }],
  ['update', shared.updateSchema, CreateUpdateDto, { id, body: 'Hello', workers: 4, photoIds: [id], taskIds: [id], writtenAt: '2026-12-01T10:00:00.000Z', trade: 'PAINT' }],
  ['update with a photo', shared.updateSchema, CreateUpdateDto, { id, photoIds: [id] }],
  ['update with nothing', shared.updateSchema, CreateUpdateDto, { id }],
  ['edited update', shared.updateEditSchema, EditUpdateDto, { body: 'Hello', workers: null }],
  ['step', shared.taskSchema, CreateTaskDto, { id, stage: 'roof', title: 'Solar', trade: 'ELECTRICAL' }],
  ['passed check', shared.checkSchema, CheckTaskDto, { passed: true, note: '' }],
  ['failed check', shared.checkSchema, CheckTaskDto, { passed: false, note: 'Crack' }],
  ['cost', shared.costSchema, CreateCostDto, { id, what: 'Sand', category: 'LABOUR', amountPaisa: 5000, spentOn: day, photoIds: [], requestId: id }],
  ['edited cost', shared.costEditSchema, EditCostDto, { what: 'Sand', category: 'OTHER', amountPaisa: 5000, spentOn: day }],
  ['decision', shared.decideSchema, DecideCostDto, { approve: false, amountPaisa: 5000, note: 'Why?' }],
  ['request', shared.requestSchema, CreateRequestDto, { id, kind: 'APPROVAL', title: 'Extra', body: 'x', amountPaisa: 5000, photoIds: [id] }],
  ['invite', shared.inviteSchema, InviteDto, { role: 'CONTRACTOR', trade: 'OVERALL', scopes: ['PAINT', 'GREY'] }],
  ['work of a contractor', shared.doingSchema, DoingDto, { trade: 'PAINT', scopes: null }],
  ['inspector', shared.inspectorSchema, InspectorProfileDto, { city: 'Lahore', years: 3, feePaisa: 5000, licence: 'PEC 1', about: 'Hi', listed: true }],
]
const long = [1, 2, 3, 7, 8, 20, 21, 40, 41, 60, 61, 80, 81, 120, 121, 200, 201, 500, 501, 600, 601, 1000, 1001, 2000, 2001].map((n) => 'x'.repeat(n))
const ODD: unknown[] = [
  null, true, false, '', ' ', '  padded  ', ' x ', ...long, 0, -1, 1, 1.5, 5, 6, 8, 9, 19, 20, 29, 30, 70, 71, 80, 81, 99, 100, 150, 151, 500, 501, -0, 90, 91, 180, 181, 1e7 - 1, 1e7, 1e12, 1e12 + 1, 1e300, '35', '5000', '123456', '۱۲۳۴۵۶', ' 123456 ', '12345',
  'PAINT', 'OVERALL', ['PAINT'], ['OVERALL'], ['PAINT', 'nothing'], ['GREY', 'GREY'], Array(12).fill('GREY'),
  [], {}, [id], [id, 'x'], [null], [[id]], Array(6).fill(id), Array(7).fill(id), Array(60).fill(id), Array(61).fill(id), id, id.toUpperCase(), `${id} `, '00000000-0000-0000-0000-000000000000', '6f9619ff-8b86-c011-b42d-00c04fc964ff',
  'A@B.test', ' a@b.test ', 'a@b', 'a.@b.test', 'a+b@c.co', 'a@b.test.', '"q"@b.test', 'é@b.test', 'karachi', 'کراچی', 'LABOUR', 'labour', 'QUESTION', 'INSPECTOR', 'NOBODY', 'toString',
  day, '2026-02-29', '2028-02-29', '2026-13-01', '01/12/2026', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00+05:00', '2026-12-01T10:00', '2026-12-01 10:00:00Z',
  { lat: 31, lng: 74 }, { lat: 91, lng: 74 }, { lat: 31 }, { lat: '31', lng: 74 }, { lat: 31, lng: 74, extra: 1 }, { lat: null, lng: null },
]

const pipe = new DtoPipe()
/** What came out, or null when it was refused. */
const byDto = (dto: new () => object, body: unknown) => pipe.transform(structuredClone(body), { type: 'body', metatype: dto }).then((v) => JSON.parse(JSON.stringify(v)) as unknown, () => null)
const byZod = (schema: z.ZodType, body: unknown) => {
  const r = schema.safeParse(body)
  return r.success ? (JSON.parse(JSON.stringify(r.data)) as unknown) : null
}

for (const [name, schema, dto, good] of PAIRS)
  test(`${name}: Zod and the DTO agree`, async () => {
    const bodies: [string, unknown][] = [['as it should be', good], ['with something extra', { ...good, extra: 1 }], ['nothing', {}], ['a list', []]]
    for (const key of Object.keys(good)) {
      const { [key]: _, ...without } = good
      bodies.push([`no ${key}`, without])
      for (const v of ODD) bodies.push([`${key} = ${JSON.stringify(v)?.slice(0, 50)}`, { ...good, [key]: v }])
    }
    for (const [what, body] of bodies) {
      // An empty change to a house is refused by the houses service, which knows what "nothing" means.
      if (dto === UpdateHouseDto && !Object.keys(body as object).length) continue
      assert.deepEqual(await byDto(dto, body), byZod(schema, body), what)
    }
  })

test('the words people see are the same, whichever side notices first', async () => {
  const say = async (dto: new () => object, body: object) => pipe.transform(body, { type: 'body', metatype: dto }).then(() => ({}) as Record<string, string>, (e) => e.fields as Record<string, string>)
  assert.deepEqual(await say(RegisterDto, {}), { name: 'Enter your name', email: 'Enter a valid email', password: 'Use at least 8 characters' })
  for (const [, schema, dto, good] of PAIRS)
    for (const key of Object.keys(good))
      for (const v of ['', 'x', 'x'.repeat(3000), 0, 1e300]) {
        if (typeof v !== typeof good[key]) continue
        const r = schema.safeParse({ ...good, [key]: v })
        const theirs = r.success ? undefined : r.error.issues.find((i) => i.path[0] === key)?.message
        // Zod's own technical sentences are never shown to people; ours are.
        if (theirs && !/^(Invalid|Too|Expected)/.test(theirs)) assert.equal((await say(dto, { ...good, [key]: v }))[key], theirs, `${dto.name}.${key} = ${String(v).slice(0, 10)}`)
      }
})
