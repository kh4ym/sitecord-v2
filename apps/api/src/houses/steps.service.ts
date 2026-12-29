import { Injectable } from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import { extraTasks, progressFrom, stageKeys, tasksFor, type Skill } from '@sitecord/shared'
import { DataSource, In, IsNull, Like, Not, type EntityManager } from 'typeorm'
import { Task } from '../work/task.entity.ts'
import { House } from './house.entity.ts'

/** The list of steps a house is built in, and how far it has got. Changes run inside their caller's transaction. */
@Injectable()
export class StepsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Adds the standard steps for the given stages, or all of them. */
  async add(tx: EntityManager, houseId: string, floors: number, only?: string[]): Promise<void> {
    await tx.insert(Task, tasksFor(floors).filter((t) => !only || only.includes(t.stage)).map((t) => ({ ...t, houseId })))
  }

  /** Someone was hired for work this house has no steps for: adds the usual ones. A finished house stays finished. */
  async addFor(tx: EntityManager, house: { id: string; floors: number; percent: number }, trade: Skill): Promise<void> {
    if (house.percent === 100 || (await tx.existsBy(Task, { houseId: house.id, trade, removedAt: IsNull() }))) return
    await tx.insert(Task, extraTasks(trade).map((t) => ({ ...t, houseId: house.id })))
    await this.syncProgress(tx, house.id, house.floors)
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

  /** Gives houses made before steps existed their list, keeping how far they had got. */
  async backfill(): Promise<void> {
    await this.db.transaction(async (tx) => {
      const houses = await tx.createQueryBuilder(House, 'h').where('NOT EXISTS (SELECT 1 FROM tasks t WHERE t.house_id = h.id)').setLock('pessimistic_write').getMany()
      for (const h of houses) {
        await this.add(tx, h.id, h.floors)
        await this.startFrom(tx, h.id, h.floors, h.stageIndex, h.stageProgress / 100)
      }
    })
  }
}
