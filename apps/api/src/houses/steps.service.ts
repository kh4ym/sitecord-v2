import { Injectable } from '@nestjs/common'
import { progressFrom, stageKeys, tasksFor } from '@sitecord/shared'
import { In, IsNull, Like, Not, type EntityManager } from 'typeorm'
import { Task } from '../work/task.entity.ts'
import { House } from './house.entity.ts'

/** The list of steps a house is built in, and how far it has got. Everything here runs inside its caller's transaction. */
@Injectable()
export class StepsService {
  /** Adds the standard steps for the given stages, or all of them. */
  async add(tx: EntityManager, houseId: string, floors: number, only?: string[]): Promise<void> {
    await tx.insert(Task, tasksFor(floors).filter((t) => !only || only.includes(t.stage)).map((t) => ({ ...t, houseId })))
  }

  /** Keeps the house's progress in step with its tasks. */
  async syncProgress(tx: EntityManager, houseId: string, floors: number): Promise<void> {
    const tasks = await tx.findBy(Task, { houseId, removedAt: IsNull() })
    const p = progressFrom(floors, tasks.map((t) => ({ stage: t.stage, done: t.doneAt !== null })))
    await tx.update(House, houseId, { stageIndex: p.stageIndex, stageProgress: p.stageProgress, percent: p.percent })
  }

  /** Marks everything before a stage as already done, plus the given share of the stage itself. Can be corrected later: only steps nobody ticked or checked are undone. */
  async startFrom(tx: EntityManager, houseId: string, floors: number, stageIndex: number, share = 0): Promise<void> {
    const keys = stageKeys(floors)
    await tx.update(Task, { houseId, stage: In(keys.slice(stageIndex)), doneById: IsNull(), passed: IsNull() }, { doneAt: null })
    await tx.update(Task, { houseId, stage: In(keys.slice(0, stageIndex)), doneAt: IsNull() }, { doneAt: () => 'now()' })
    const current = await tx.find(Task, { where: { houseId, stage: keys[stageIndex], removedAt: IsNull() }, order: { sort: 'ASC' } })
    const done = current.slice(0, Math.round(current.length * share)).map((t) => t.id)
    if (done.length) await tx.update(Task, { id: In(done) }, { doneAt: () => 'now()' })
    await this.syncProgress(tx, houseId, floors)
  }

  /** Changes the steps when floors are added or taken away. The slab above moves with the top floor. False when work there has already started. */
  async changeFloors(tx: EntityManager, houseId: string, from: number, to: number): Promise<boolean> {
    const low = Math.min(from, to)
    // The floor that was or becomes the top one, then those being added or taken away.
    const [last, ...changing] = Array.from({ length: Math.max(from, to) - low + 1 }, (_, i) => `floor-${low - 1 + i}`) as [string, ...string[]]
    if (to < from && (await tx.existsBy(Task, { houseId, stage: In(changing), removedAt: IsNull(), doneAt: Not(IsNull()) }))) return false
    await tx.update(Task, { houseId, stage: In(changing) }, { removedAt: () => 'now()' })
    if (to > from) await this.add(tx, houseId, to, changing)
    const slab = { houseId, stage: last, title: Like('Floor slab above%'), removedAt: IsNull() }
    if (to < from) await tx.update(Task, slab, { removedAt: () => 'now()' })
    else if (!(await tx.existsBy(Task, slab))) {
      const t = tasksFor(to).find((x) => x.stage === last && x.title.startsWith('Floor slab above'))!
      await tx.insert(Task, { ...t, houseId })
    }
    return true
  }
}
