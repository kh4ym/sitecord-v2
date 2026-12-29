import { Injectable } from '@nestjs/common'
import { InjectEntityManager } from '@nestjs/typeorm'
import { isSpecialist, mayIn, stageKeys, type HouseSummary, type Msg, type Task as TaskSeen, type Text, type Update, type User, type Work } from '@sitecord/shared'
import { EntityManager, In, IsNull, Not } from 'typeorm'
import { invalid } from '../common/validation.ts'
import { addOnce } from '../db/data-source.ts'
import { HistoryService } from '../history/history.service.ts'
import { HouseAccess } from '../houses/house-access.service.ts'
import { StepsService } from '../houses/steps.service.ts'
import { conflict, forbidden, notFound } from '../lib/errors.ts'
import { Photo } from '../photos/photo.entity.ts'
import { PhotosService, photosOf } from '../photos/photos.service.ts'
import { SiteUpdate } from './site-update.entity.ts'
import { Task } from './task.entity.ts'
import { CheckTaskDto, CreateTaskDto, CreateUpdateDto, EditUpdateDto } from './work.dto.ts'

/** Mistakes can be put right for a day. After that an update is part of the record. */
const CHANGEABLE = "u.created_at > now() - interval '1 day'"

/** Worth recording only when an update waited for a signal, and never a date that can't be right. */
function waited(writtenAt: string | null): Date | null {
  const minutes = writtenAt ? (Date.now() - Date.parse(writtenAt)) / 60_000 : 0
  return minutes > 10 && minutes < 60 * 24 * 60 ? new Date(writtenAt!) : null
}

@Injectable()
export class WorkService {
  constructor(
    @InjectEntityManager() private readonly db: EntityManager,
    private readonly access: HouseAccess,
    private readonly steps: StepsService,
    private readonly photos: PhotosService,
    private readonly history: HistoryService,
  ) {}

  async list(userId: string, h: HouseSummary): Promise<Work> {
    const stages = stageKeys(h.floors)
    const found = await this.db.find(Task, { where: { houseId: h.id, removedAt: IsNull(), ...(isSpecialist(h) && { trade: In([...h.trades]) }) }, relations: { doneBy: true, checkedBy: true }, order: { sort: 'ASC' } })
    // Building order. Steps of a stage this house no longer has come last.
    const place = (t: Task) => (stages.includes(t.stage) ? stages.indexOf(t.stage) : stages.length)
    const tasks = found
      .sort((a, b) => place(a) - place(b))
      .map((t): TaskSeen => ({
        id: t.id,
        stage: t.stage,
        trade: t.trade,
        title: t.title,
        done: t.doneAt !== null,
        doneBy: t.doneBy?.name ?? null,
        doneAt: t.doneAt as unknown as string | null,
        needsCheck: t.needsCheck,
        passed: t.passed,
        checkNote: t.checkNote,
        checkedBy: t.checkedBy?.name ?? null,
        checkedAt: t.checkedAt as unknown as string | null,
      }))
    const updates = await this.db
      .createQueryBuilder(SiteUpdate, 'u')
      .innerJoin('u.author', 'a')
      .select(['u.id AS id', 'u.trade AS trade', 'a.name AS author', 'u.body AS body', 'u.workers AS workers', 'u.finished AS finished'])
      .addSelect('u.writtenAt', 'writtenAt')
      .addSelect('u.createdAt', 'createdAt')
      .addSelect('u.editedAt IS NOT NULL', 'edited')
      .addSelect(`u.authorId = :userId AND :works AND ${CHANGEABLE}`, 'changeable')
      .addSelect(photosOf('u', 'update_id'), 'photos')
      .where('u.houseId = :houseId', { houseId: h.id, userId, works: mayIn(h, 'doWork') })
      // Someone hired for one kind of work hears about that, general news, and what they wrote.
      .andWhere(isSpecialist(h) ? '(u.trade IS NULL OR u.trade = :trade OR u.authorId = :userId)' : 'true', { trade: h.trade })
      .orderBy('u.createdAt', 'DESC')
      .limit(60)
      .getRawMany<Update>()
    return { tasks, updates }
  }

  private mustReport(h: HouseSummary, trade: Task['trade']): void {
    if (!h.trades.includes(trade)) throw forbidden('That work belongs to someone else on this house')
  }

  /** Ticks steps off. Returns those that weren't already done. */
  private async finish(tx: EntityManager, h: HouseSummary, userId: string, ids: string[]): Promise<Task[]> {
    if (!ids.length) return []
    // The house is locked, so nobody else can tick the same steps in between.
    const done = await tx.findBy(Task, { houseId: h.id, id: In(ids), removedAt: IsNull(), doneAt: IsNull() })
    for (const t of done) this.mustReport(h, t.trade)
    if (done.length) await tx.update(Task, { id: In(done.map((t) => t.id)) }, { doneAt: () => 'now()', doneById: userId, passed: null, checkNote: null, checkedById: null, checkedAt: null })
    await this.steps.syncProgress(tx, h.id, h.floors)
    return done
  }

  private async tellInspector(tx: EntityManager, houseId: string, actorId: string, done: Task[]): Promise<void> {
    const steps = done.filter((t) => t.needsCheck).map((t) => t.title)
    if (steps.length)
      await this.history.record(tx, { houseId, actorId, text: { t: 'Ready to be checked: {$steps}', p: { steps } }, tell: { who: 'check', title: { t: 'Ready for you to check' }, body: { t: '{$steps}', p: { steps } }, link: '/build' } })
  }

  async addUpdate(user: User, houseId: string, u: CreateUpdateDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'doWork', { lock: true })
      const trade = isSpecialist(h) ? h.trades[0]! : u.trade
      if (trade) this.mustReport(h, trade)
      // The same update, sent again after a lost connection, counts once.
      if (!(await addOnce(tx, SiteUpdate, { id: u.id, houseId: h.id, authorId: user.id, trade, body: u.body, workers: u.workers, writtenAt: waited(u.writtenAt) }))) return
      await this.photos.attach(tx, h.id, user.id, u.photoIds, { updateId: u.id })
      const done = await this.finish(tx, h, user.id, u.taskIds)
      const steps = done.map((t) => t.title)
      await tx.update(SiteUpdate, u.id, { finished: steps })
      const summary: Text = steps.length ? { t: 'Finished: {$steps}', p: { steps } } : u.body || { t: 'New photos' }
      const text: Msg = steps.length
        ? { t: '{name} posted an update. Finished: {$steps}', p: { name: user.name, steps } }
        : u.body
          ? { t: '{name} posted an update. {note}', p: { name: user.name, note: u.body } }
          : { t: '{name} posted new photos', p: { name: user.name } }
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text, tell: { who: 'viewBudget', title: { t: 'Update from {name}', p: { name: user.name } }, body: summary, link: '/build' } })
      await this.tellInspector(tx, h.id, user.id, done)
    })
  }

  /** An update this person wrote and may still change, locked until the transaction ends. */
  private async ownUpdate(tx: EntityManager, houseId: string, userId: string, id: string): Promise<SiteUpdate> {
    const { entities, raw } = await tx
      .createQueryBuilder(SiteUpdate, 'u')
      .addSelect(CHANGEABLE, 'fresh')
      .where('u.id = :id AND u.houseId = :houseId', { id, houseId })
      .setLock('pessimistic_write')
      .getRawAndEntities<{ fresh: boolean }>()
    const [u] = entities
    if (!u) throw notFound('Update not found')
    if (u.authorId !== userId) throw forbidden()
    if (!raw[0]!.fresh) throw conflict('An update can only be changed for a day after it is posted')
    return u
  }

  async editUpdate(user: User, houseId: string, id: string, change: EditUpdateDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'doWork')
      const u = await this.ownUpdate(tx, h.id, user.id, id)
      if (!change.body && !u.finished.length && !(await tx.existsBy(Photo, { updateId: u.id }))) throw invalid({ body: 'Add a photo, a note or a finished step' })
      await tx.update(SiteUpdate, u.id, { body: change.body, workers: change.workers, editedAt: () => 'now()' })
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text: { t: '{name} corrected an update', p: { name: user.name } } })
    })
  }

  /** The update and its photos go. Steps it finished stay as they are, and history says it was removed. */
  async removeUpdate(user: User, houseId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'doWork')
      const u = await this.ownUpdate(tx, h.id, user.id, id)
      await tx.delete(Photo, { updateId: u.id })
      await tx.delete(SiteUpdate, u.id)
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text: { t: '{name} removed an update', p: { name: user.name } } })
    })
  }

  async tick(user: User, houseId: string, id: string, done: boolean): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'doWork', { lock: true })
      const task = await tx.findOneBy(Task, { id, houseId: h.id, removedAt: IsNull() })
      if (!task) throw notFound('Step not found')
      this.mustReport(h, task.trade)
      if ((task.doneAt !== null) === done) return
      if (!done && task.passed) throw conflict('An inspector has passed this step, so it stays done')
      const text: Msg = { t: done ? '{name} finished: {$steps}' : '{name} reopened: {$steps}', p: { name: user.name, steps: task.title } }
      const finished = done ? await this.finish(tx, h, user.id, [id]) : []
      if (!done) {
        await tx.update(Task, id, { doneAt: null, doneById: null })
        await this.steps.syncProgress(tx, h.id, h.floors)
      }
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text, tell: { who: 'viewBudget', title: text, link: '/build' } })
      await this.tellInspector(tx, h.id, user.id, finished)
    })
  }

  /** The inspector's answer. A step that needs fixing is open again. */
  async check(user: User, houseId: string, id: string, c: CheckTaskDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'check', { lock: true })
      const task = await tx.findOneBy(Task, { id, houseId: h.id, removedAt: IsNull(), doneAt: Not(IsNull()) })
      if (!task) throw conflict('This step is not ready to be checked')
      await tx.update(Task, id, { passed: c.passed, checkNote: c.note || null, checkedById: user.id, checkedAt: () => 'now()', ...(!c.passed && { doneAt: null }) })
      await this.steps.syncProgress(tx, h.id, h.floors)
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        text: c.passed ? { t: '{name} checked and passed: {$steps}', p: { name: user.name, steps: task.title } } : { t: '{name} asked for a fix: {$steps}. {note}', p: { name: user.name, steps: task.title, note: c.note } },
        tell: { who: await this.access.concernedBy(h, task.trade, tx), title: { t: c.passed ? 'Passed: {$steps}' : 'Needs fixing: {$steps}', p: { steps: task.title } }, body: c.note || undefined, link: '/build' },
      })
    })
  }

  async addTask(user: User, houseId: string, t: CreateTaskDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'doWork', { lock: true })
      if (!stageKeys(h.floors).includes(t.stage)) throw notFound('Stage not found')
      this.mustReport(h, t.trade)
      if (!(await addOnce(tx, Task, { id: t.id, houseId: h.id, trade: t.trade, stage: t.stage, title: t.title, sort: 100 }))) return
      await this.steps.syncProgress(tx, h.id, h.floors)
      const text: Msg = { t: '{name} added a step: {$steps}', p: { name: user.name, steps: t.title } }
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text, tell: { who: 'viewBudget', title: text, link: '/build' } })
    })
  }

  async removeTask(user: User, houseId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'manageHouse', { lock: true })
      const task = await tx.findOneBy(Task, { id, houseId: h.id, removedAt: IsNull() })
      if (!task) throw notFound('Step not found')
      await tx.update(Task, id, { removedAt: () => 'now()' })
      await this.steps.syncProgress(tx, h.id, h.floors)
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text: { t: '{name} removed a step: {$steps}', p: { name: user.name, steps: task.title } } })
    })
  }
}
