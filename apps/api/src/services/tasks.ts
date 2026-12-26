import { progressFrom, stageKeys, tasksFor } from '@sitecord/shared'
import { db, type Query } from '../db/index.ts'

/** Adds the standard steps for the given stages, or all of them. */
export async function addTasks(q: Query, houseId: string, floors: number, only?: string[]): Promise<void> {
  for (const t of tasksFor(floors)) {
    if (only && !only.includes(t.stage)) continue
    await q('INSERT INTO tasks (house_id, stage, title, sort, needs_check) VALUES ($1, $2, $3, $4, $5)', [houseId, t.stage, t.title, t.sort, t.needsCheck])
  }
}

/** Keeps the house's progress in step with its tasks. */
export async function syncProgress(q: Query, houseId: string, floors: number): Promise<void> {
  const tasks = await q<{ stage: string; done: boolean }>('SELECT stage, done_at IS NOT NULL AS done FROM tasks WHERE house_id = $1 AND removed_at IS NULL', [houseId])
  const p = progressFrom(floors, tasks)
  await q('UPDATE houses SET stage_index = $2, stage_progress = $3, percent = $4 WHERE id = $1', [houseId, p.stageIndex, p.stageProgress, p.percent])
}

/** Marks everything before a stage as already done, plus the given share of the stage itself. Can be corrected later: only steps nobody ticked or checked are undone. */
export async function startFrom(q: Query, houseId: string, floors: number, stageIndex: number, share = 0): Promise<void> {
  const keys = stageKeys(floors)
  await q('UPDATE tasks SET done_at = NULL WHERE house_id = $1 AND stage = ANY($2) AND done_by IS NULL AND passed IS NULL', [houseId, keys.slice(stageIndex)])
  await q('UPDATE tasks SET done_at = now() WHERE house_id = $1 AND stage = ANY($2) AND done_at IS NULL', [houseId, keys.slice(0, stageIndex)])
  await q(
    `UPDATE tasks SET done_at = now() WHERE id IN (
       SELECT id FROM tasks WHERE house_id = $1 AND stage = $2 AND removed_at IS NULL ORDER BY sort
       LIMIT (SELECT round(count(*) * $3::numeric) FROM tasks WHERE house_id = $1 AND stage = $2 AND removed_at IS NULL))`,
    [houseId, keys[stageIndex], share],
  )
  await syncProgress(q, houseId, floors)
}

/** Changes the steps when floors are added or taken away. The slab above moves with the top floor. */
export async function changeFloors(q: Query, houseId: string, from: number, to: number): Promise<boolean> {
  const low = Math.min(from, to)
  const affected = Array.from({ length: Math.max(from, to) - low + 1 }, (_, i) => `floor-${low - 1 + i}`)
  const [started] = await q('SELECT 1 FROM tasks WHERE house_id = $1 AND stage = ANY($2) AND removed_at IS NULL AND done_at IS NOT NULL LIMIT 1', [houseId, affected.slice(to > from ? 99 : 1)])
  if (started) return false
  await q('UPDATE tasks SET removed_at = now() WHERE house_id = $1 AND stage = ANY($2)', [houseId, affected.slice(1)])
  if (to > from) await addTasks(q, houseId, to, affected.slice(1))
  const last = `floor-${low - 1}`
  const slab = "house_id = $1 AND stage = $2 AND title LIKE 'Floor slab above%' AND removed_at IS NULL"
  if (to < from) await q(`UPDATE tasks SET removed_at = now() WHERE ${slab}`, [houseId, last])
  else if (!(await q(`SELECT 1 FROM tasks WHERE ${slab}`, [houseId, last])).length) {
    const t = tasksFor(to).find((x) => x.stage === last && x.title.startsWith('Floor slab above'))!
    await q('INSERT INTO tasks (house_id, stage, title, sort, needs_check) VALUES ($1, $2, $3, $4, true)', [houseId, last, t.title, t.sort])
  }
  return true
}

/** Gives houses made before steps existed their list, keeping how far they had got. */
export async function backfillTasks(): Promise<void> {
  await db.tx(async (q) => {
    const houses = await q('SELECT id, floors, stage_index, stage_progress FROM houses h WHERE NOT EXISTS (SELECT 1 FROM tasks t WHERE t.house_id = h.id) FOR UPDATE')
    for (const h of houses) {
      await addTasks(q, h.id, h.floors)
      await startFrom(q, h.id, h.floors, h.stage_index, h.stage_progress / 100)
    }
  })
}
