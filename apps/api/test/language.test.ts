import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import * as shared from '@sitecord/shared'

const { UR, say, word, parseMoney, formatMoney } = shared

test('every Urdu sentence keeps the same blanks as the English one', () => {
  const blanks = (s: string) => (s.match(/\{[^}]*\}/g) ?? []).sort()
  for (const [en, ur] of Object.entries(UR)) assert.deepEqual(blanks(ur), blanks(en), en)
})

test('everything the server can say has Urdu', () => {
  const src = path.resolve(import.meta.dirname, '../../src')
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(path.join(src, f), 'utf8'))
  files.push(readFileSync(path.resolve(src, '../../../packages/shared/src/schemas.ts'), 'utf8'))
  const text = `('[^'\\n]+'|"[^"\\n]+")`
  const patterns = [`(?:conflict|notFound|forbidden|unauthorized)\\(${text}`, `\\(m = ${text}`, `invalid\\('\\w+', ${text}`, `new HttpError\\(\\d+, '\\w+', ${text}`, `(?:message|email|body|photoIds): ${text}`, `(?:min|max|email|date)\\((?:[\\w ]+, )?${text}`, `refine\\([^\\n]*, ${text}\\)`]
  const found = new Set(files.flatMap((f) => patterns.flatMap((p) => [...f.matchAll(new RegExp(p, 'g'))].map((m) => m[1]!.slice(1, -1)))))
  assert.ok(found.size > 60, `only ${found.size} sentences found`)
  // Sample data and settings that are not sentences for people.
  const missing = [...found].filter((s) => /^[A-Z].* /.test(s) && !Object.hasOwn(UR, s))
  assert.deepEqual(missing, [])
})

test('roles, stages, steps and cities all have Urdu', () => {
  const words = [
    ...Object.values(shared.ROLE_LABELS), ...Object.values(shared.ROLE_HINTS), ...shared.stagesFor(shared.MAX_FLOORS), ...shared.tasksFor(2).map((t) => t.title),
    ...Object.values(shared.COST_CATEGORIES), ...Object.values(shared.REQUEST_KINDS), ...shared.CITIES, ...Object.values(shared.PLOT_PRESETS).map((p) => p.label), shared.plotProblem(20, 150)!,
  ]
  assert.deepEqual(words.filter((w) => !Object.hasOwn(UR, w)), [])
})

test('sentences are filled in for each language', () => {
  const plain = (s: string) => s.replace(/[\u2068\u2069]/g, '')
  const joined = { t: '{name} joined as {~role}', p: { name: 'Zain', role: 'Site supervisor' } } as const
  assert.equal(say('en', joined), 'Zain joined as site supervisor')
  assert.equal(plain(say('ur', joined)), 'Zain بطور سائٹ سپروائزر شامل ہو گئے')
  assert.equal(say('en', { t: 'Finished: {$steps}', p: { steps: ['Columns', 'Solar panels'] } }), 'Finished: Columns, Solar panels')
  assert.equal(plain(say('ur', { t: 'Finished: {$steps}', p: { steps: ['Columns', 'Solar panels'] } })), 'مکمل: کالم، Solar panels')
  assert.equal(word('ur', 'constructor'), 'constructor')
})

test('money and cities work in Urdu', () => {
  assert.equal(formatMoney(1_80_00_000 * 100, 'ur'), '1.8 کروڑ روپے')
  assert.equal(formatMoney(45_000 * 100, 'ur'), '45,000 روپے')
  for (const text of ['۱٫۸ کروڑ', '1.8 کروڑ روپے', '۱،۸۰،۰۰،۰۰۰', '1.8 crore']) assert.equal(parseMoney(text), 1_80_00_000 * 100, text)
  assert.equal(parseMoney('80 ہزار'), 80_000 * 100)
  assert.equal(parseMoney('3 bags'), null)
  assert.equal(shared.englishCity('لاہور'), 'Lahore')
  assert.equal(shared.englishCity('Jhelum'), 'Jhelum')
})
