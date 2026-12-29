import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { can, type Cost as CostSeen, type CostCategory, type Decision, type HouseSummary, type Money, type User } from '@sitecord/shared'
import { Repository, type EntityManager } from 'typeorm'
import { invalid } from '../common/validation.ts'
import { addOnce } from '../db/data-source.ts'
import { HistoryService } from '../history/history.service.ts'
import { HouseAccess } from '../houses/house-access.service.ts'
import { HttpError, conflict, forbidden, notFound } from '../lib/errors.ts'
import { Photo } from '../photos/photo.entity.ts'
import { PhotosService, photosOf } from '../photos/photos.service.ts'
import { HouseRequest } from '../requests/house-request.entity.ts'
import { Cost } from './cost.entity.ts'
import { CreateCostDto, DecideCostDto, EditCostDto } from './money.dto.ts'

@Injectable()
export class MoneyService {
  constructor(
    @InjectRepository(Cost) private readonly costs: Repository<Cost>,
    @InjectRepository(HouseRequest) private readonly requests: Repository<HouseRequest>,
    private readonly access: HouseAccess,
    private readonly photos: PhotosService,
    private readonly history: HistoryService,
  ) {}

  /** The owner and family see every cost. A contractor sees only the ones they added. */
  private visible(userId: string, h: HouseSummary) {
    const found = this.costs.createQueryBuilder('c').where('c.houseId = :houseId', { houseId: h.id })
    return can(h.role, 'viewBudget') ? found : found.andWhere('c.addedById = :userId', { userId })
  }

  async list(userId: string, h: HouseSummary): Promise<Money> {
    const costs = await this.visible(userId, h)
      .innerJoin('c.addedBy', 'u')
      .select(['c.id AS id', 'c.what AS what', 'c.category AS category', 'c.status AS status', 'c.note AS note'])
      .addSelect('CAST(c.amountPaisa AS float8)', 'amountPaisa')
      .addSelect('CAST(c.spentOn AS text)', 'spentOn')
      .addSelect('u.name', 'addedBy')
      .addSelect('c.addedById = :me', 'mine')
      .addSelect(photosOf('c', 'cost_id'), 'photos')
      .setParameter('me', userId)
      .orderBy("CASE WHEN c.status = 'PENDING' THEN 0 ELSE 1 END")
      .addOrderBy('c.spentOn', 'DESC')
      .addOrderBy('c.createdAt', 'DESC')
      .limit(300)
      .getRawMany<CostSeen>()
    const totals = await this.visible(userId, h)
      .select(['c.category AS category', 'c.status AS status'])
      .addSelect('CAST(sum(c.amountPaisa) AS float8)', 'paisa')
      .groupBy('c.category')
      .addGroupBy('c.status')
      .getRawMany<{ category: CostCategory; status: Decision; paisa: number }>()
    const sum = (status: Decision) => totals.filter((t) => t.status === status).reduce((n, t) => n + t.paisa, 0)
    return {
      budgetPaisa: h.budgetPaisa,
      approvedPaisa: sum('APPROVED'),
      pendingPaisa: sum('PENDING'),
      byCategory: totals.filter((t) => t.status === 'APPROVED').map(({ category, paisa }) => ({ category, paisa })).sort((a, b) => b.paisa - a.paisa),
      extras: await this.extras(h.id),
      costs,
    }
  }

  /** Saying yes to an extra is a promise, not a payment, so it waits here until its cost is added. */
  private extras(houseId: string) {
    return this.requests
      .createQueryBuilder('r')
      .innerJoin('r.author', 'u')
      .select(['r.id AS id', 'r.title AS title', 'u.name AS author'])
      .addSelect('CAST(r.amountPaisa AS float8)', 'amountPaisa')
      .where("r.houseId = :houseId AND r.kind = 'APPROVAL' AND r.status = 'APPROVED' AND r.amountPaisa IS NOT NULL", { houseId })
      .andWhere("NOT EXISTS (SELECT 1 FROM costs c WHERE c.request_id = r.id AND c.status <> 'DECLINED')")
      .orderBy('r.decidedAt', 'DESC')
      .limit(100)
      .getRawMany<Money['extras'][number]>()
  }

  async add(user: User, houseId: string, c: CreateCostDto): Promise<void> {
    await this.costs.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'addCost')
      const owner = can(h.role, 'decide')
      if (!owner && !c.photoIds.length) throw new HttpError(400, 'VALIDATION', 'Add a photo of the receipt', { photoIds: 'Add a photo of the receipt' })
      if (c.requestId && !(await tx.existsBy(HouseRequest, { id: c.requestId, houseId: h.id, kind: 'APPROVAL', status: 'APPROVED' }))) throw notFound('Request not found')
      const { photoIds, ...values } = c
      // The owner's own costs need nobody's approval; everyone else's wait for the owner.
      const decided = owner ? { status: 'APPROVED' as const, decidedById: user.id, decidedAt: () => 'now()' } : { status: 'PENDING' as const }
      if (!(await addOnce(tx, Cost, { ...values, houseId: h.id, addedById: user.id, ...decided }))) return
      await this.photos.attach(tx, h.id, user.id, photoIds, { costId: c.id })
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        money: true,
        text: { t: '{name} added a cost: {what}, {#money}', p: { name: user.name, what: c.what, money: c.amountPaisa } },
        // Amounts stay out of alerts, which can show on a locked phone.
        tell: owner ? undefined : { who: 'decide', title: { t: 'A cost needs your approval' }, body: { t: '{what}, from {name}', p: { what: c.what, name: user.name } }, link: '/money' },
      })
    })
  }

  /** A cost on this house, locked until the transaction ends. */
  private async find(tx: EntityManager, houseId: string, id: string): Promise<Cost> {
    const cost = await tx.findOne(Cost, { where: { id, houseId }, lock: { mode: 'pessimistic_write' } })
    if (!cost) throw notFound('Cost not found')
    return cost
  }

  /** Whoever added a cost can correct it until it is approved. A declined one goes back to the owner. Owners can always correct their own. */
  async edit(user: User, houseId: string, id: string, change: EditCostDto): Promise<void> {
    await this.costs.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'addCost')
      const c = await this.find(tx, h.id, id)
      if (c.addedById !== user.id) throw forbidden()
      const owner = can(h.role, 'decide')
      if (!owner && c.status === 'APPROVED') throw conflict('That has already been decided')
      const again = !owner && c.status === 'DECLINED'
      await tx.update(Cost, c.id, { ...change, ...(again && { status: 'PENDING', note: null, decidedById: null, decidedAt: null }) })
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        money: true,
        text:
          c.amountPaisa === change.amountPaisa
            ? { t: '{name} changed a cost: {what}, {#money}', p: { name: user.name, what: change.what, money: change.amountPaisa } }
            : { t: '{name} changed a cost: {what}, from {#before} to {#money}', p: { name: user.name, what: change.what, before: c.amountPaisa, money: change.amountPaisa } },
        tell: again ? { who: 'decide', title: { t: 'A cost needs your approval' }, body: { t: '{what}, from {name}', p: { what: change.what, name: user.name } }, link: '/money' } : undefined,
      })
    })
  }

  /** Taking back a cost that was never approved. History keeps what it was. */
  async remove(user: User, houseId: string, id: string): Promise<void> {
    await this.costs.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'addCost')
      const c = await this.find(tx, h.id, id)
      if (c.addedById !== user.id) throw forbidden()
      if (c.status === 'APPROVED') throw conflict('That has already been decided')
      await tx.delete(Photo, { costId: c.id })
      await tx.delete(Cost, c.id)
      await this.history.record(tx, { houseId: h.id, actorId: user.id, money: true, text: { t: '{name} took back a cost: {what}, {#money}', p: { name: user.name, what: c.what, money: c.amountPaisa } } })
    })
  }

  async decide(user: User, houseId: string, id: string, { approve, amountPaisa, note }: DecideCostDto): Promise<void> {
    await this.costs.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'decide')
      const c = await this.find(tx, h.id, id)
      const status = approve ? 'APPROVED' : 'DECLINED'
      if (c.status === status) throw conflict('That has already been decided')
      if (amountPaisa !== undefined && amountPaisa !== c.amountPaisa) throw conflict('This cost has just changed. Look at it again.')
      if (!approve && !note && c.addedById !== user.id) throw invalid({ note: 'Say why, so they can put it right' })
      await tx.update(Cost, c.id, { status, decidedById: user.id, decidedAt: () => 'now()', note: approve ? null : note || null })
      const p = { name: user.name, what: c.what, money: c.amountPaisa }
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        money: true,
        text: approve ? { t: '{name} approved a cost: {what}, {#money}', p } : note ? { t: '{name} declined a cost: {what}, {#money}. {note}', p: { ...p, note } } : { t: '{name} declined a cost: {what}, {#money}', p },
        // The reason may mention an amount, so it is read in the app rather than in the alert.
        tell: { who: [c.addedById], title: { t: approve ? 'Cost approved' : 'Cost declined' }, body: approve || !note ? c.what : { t: '{what}. Open it to see why.', p: { what: c.what } }, link: '/money' },
      })
    })
  }
}
