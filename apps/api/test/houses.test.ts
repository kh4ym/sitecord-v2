import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { can, progressFrom, stagesFor, tasksFor } from '@sitecord/shared'
import { boot } from './helpers.ts'

const { browser, stop } = await boot()
after(stop)

test('people see only the houses they belong to', async () => {
  const owner = browser()
  const inspector = browser()
  await owner.send('POST', '/auth/demo/owner')
  await inspector.send('POST', '/auth/demo/inspector')
  const all = (await owner.send('GET', '/houses')).body
  const theirs = (await inspector.send('GET', '/houses')).body
  assert.equal(all.length, 2)
  assert.equal(theirs.length, 1)
  assert.equal(theirs[0].role, 'INSPECTOR')
  const hidden = all.find((h: { id: string }) => h.id !== theirs[0].id)
  assert.equal((await inspector.send('GET', `/houses/${hidden.id}`)).status, 404)
  assert.equal((await inspector.send('GET', '/houses/not-an-id')).status, 404)
  assert.equal((await inspector.send('GET', `/houses/${theirs[0].id}`)).body.members.length, 4)
  assert.equal((await browser().send('GET', '/houses')).status, 401)
})

test('role rules', () => {
  assert.ok(!can('INSPECTOR', 'viewMoney'))
  assert.ok(!can('CONTRACTOR', 'decide'))
  assert.ok(!can('SUPERVISOR', 'viewMoney'))
  assert.ok(!can('LOCAL_REP', 'decide'))
  assert.ok(!can('OWNER', 'check'), 'owners cannot pass their own inspections')
})

test('progress runs from 0 to 100 for every height', () => {
  for (let floors = 1; floors <= 5; floors++) {
    const last = stagesFor(floors).length - 1
    assert.equal(last, floors + 3)
    const all = (done: boolean) => tasksFor(floors).map((t) => ({ stage: t.stage, done }))
    assert.deepEqual(progressFrom(floors, all(false)), { stageIndex: 0, stageProgress: 0, percent: 0 })
    assert.deepEqual(progressFrom(floors, all(true)), { stageIndex: last, stageProgress: 100, percent: 100 })
    assert.ok(progressFrom(floors, all(true).with(-1, { stage: 'finishing', done: false })).percent < 100, 'one step short is not finished')
  }
})
