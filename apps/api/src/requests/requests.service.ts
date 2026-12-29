import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { can, type HouseSummary, type RequestDetail, type RequestSummary, type User } from '@sitecord/shared'
import { Repository, type EntityManager } from 'typeorm'
import { addOnce } from '../db/data-source.ts'
import { HistoryService } from '../history/history.service.ts'
import { HouseAccess } from '../houses/house-access.service.ts'
import { conflict, forbidden, notFound } from '../lib/errors.ts'
import { PhotosService, photosOf } from '../photos/photos.service.ts'
import { HouseRequest } from './house-request.entity.ts'
import { RequestMessage } from './request-message.entity.ts'
import { CloseRequestDto, CreateRequestDto, ReplyDto } from './requests.dto.ts'

@Injectable()
export class RequestsService {
  constructor(
    @InjectRepository(HouseRequest) private readonly requests: Repository<HouseRequest>,
    @InjectRepository(RequestMessage) private readonly messages: Repository<RequestMessage>,
    private readonly access: HouseAccess,
    private readonly photos: PhotosService,
    private readonly history: HistoryService,
  ) {}

  /** Requests that mention money are hidden from people who may not see money. */
  private visible(userId: string, h: HouseSummary) {
    const found = this.requests
      .createQueryBuilder('r')
      .innerJoin('r.author', 'a')
      .select(['r.id AS id', 'r.kind AS kind', 'r.title AS title', 'r.status AS status', 'a.name AS author'])
      .addSelect('CAST(r.amountPaisa AS float8)', 'amountPaisa')
      .addSelect('r.authorId = :userId', 'mine')
      .addSelect('(SELECT count(*)::int FROM request_messages m WHERE m.request_id = r.id)', 'replies')
      .addSelect('r.createdAt', 'createdAt')
      .where('r.houseId = :houseId', { houseId: h.id, userId })
    return can(h.role, 'viewMoney') ? found : found.andWhere('r.amountPaisa IS NULL')
  }

  list(userId: string, h: HouseSummary): Promise<RequestSummary[]> {
    return this.visible(userId, h).orderBy("CASE WHEN r.status = 'OPEN' THEN 0 ELSE 1 END").addOrderBy('r.createdAt', 'DESC').limit(200).getRawMany()
  }

  async one(userId: string, h: HouseSummary, id: string): Promise<RequestDetail> {
    const r = await this.visible(userId, h)
      .leftJoin('r.decidedBy', 'd')
      .addSelect('r.body', 'body')
      .addSelect('d.name', 'decidedBy')
      .addSelect(photosOf('r', 'request_id'), 'photos')
      .andWhere('r.id = :id', { id })
      .getRawOne<Omit<RequestDetail, 'messages'>>()
    if (!r) throw notFound('Request not found')
    const messages = await this.messages.find({ where: { requestId: id }, relations: { author: true }, order: { createdAt: 'ASC' } })
    return { ...r, messages: messages.map((m) => ({ id: m.id, author: m.author.name, mine: m.authorId === userId, body: m.body, createdAt: m.createdAt as unknown as string })) }
  }

  /** A request this person may see, locked until the transaction ends. */
  private async find(tx: EntityManager, h: HouseSummary, id: string): Promise<HouseRequest> {
    const r = await tx.findOne(HouseRequest, { where: { id, houseId: h.id }, lock: { mode: 'pessimistic_write' } })
    if (!r || (r.amountPaisa !== null && !can(h.role, 'viewMoney'))) throw notFound('Request not found')
    return r
  }

  async add(user: User, houseId: string, { photoIds, ...r }: CreateRequestDto): Promise<void> {
    await this.requests.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'ask')
      if (r.kind === 'APPROVAL' && can(h.role, 'decide')) throw conflict('You already have the final say. Ask a question instead.')
      if (r.amountPaisa !== null && (r.kind !== 'APPROVAL' || !can(h.role, 'viewMoney'))) throw forbidden('You can’t add an amount to this')
      if (!(await addOnce(tx, HouseRequest, { ...r, houseId: h.id, authorId: user.id }))) return
      await this.photos.attach(tx, h.id, user.id, photoIds, { requestId: r.id })
      const asks = ({ QUESTION: '{name} asked', APPROVAL: '{name} needs a yes or no', PROBLEM: '{name} reported a problem' } as const)[r.kind]
      // Approvals go to the owner. Questions and problems go to everyone who might answer.
      const who = r.kind === 'APPROVAL' ? ('decide' as const) : (await this.access.membersOf(h.id, tx)).map((m) => m.id)
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        money: r.amountPaisa !== null,
        text: { t: `${asks}: {title}`, p: { name: user.name, title: r.title } },
        tell: { who, title: { t: asks, p: { name: user.name } }, body: r.title, link: `/requests?open=${r.id}` },
      })
    })
  }

  async reply(user: User, houseId: string, id: string, m: ReplyDto): Promise<void> {
    await this.requests.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'ask')
      const r = await this.find(tx, h, id)
      if (!(await addOnce(tx, RequestMessage, { id: m.id, requestId: r.id, authorId: user.id, body: m.body }))) return
      // Whoever asked, and everyone who has answered, as long as they are still on the house.
      const talking = new Set([r.authorId, ...(await tx.findBy(RequestMessage, { requestId: r.id })).map((x) => x.authorId)])
      const who = (await this.access.membersOf(h.id, tx)).map((x) => x.id).filter((x) => talking.has(x))
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        money: r.amountPaisa !== null,
        text: { t: '{name} replied to: {title}', p: { name: user.name, title: r.title } },
        tell: { who, title: { t: '{name} replied', p: { name: user.name } }, body: r.title, link: `/requests?open=${r.id}` },
      })
    })
  }

  async close(user: User, houseId: string, id: string, { approve }: CloseRequestDto): Promise<void> {
    await this.requests.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'ask')
      const r = await this.find(tx, h, id)
      if (r.status !== 'OPEN') throw conflict('That has already been closed')
      const approval = r.kind === 'APPROVAL'
      if (approval ? !can(h.role, 'decide') : r.authorId !== user.id && !can(h.role, 'decide')) throw forbidden(approval ? 'Only the owner can decide this' : undefined)
      if (approval && approve === undefined) throw conflict('Choose yes or no')
      const status = !approval ? 'DONE' : approve ? 'APPROVED' : 'DECLINED'
      await tx.update(HouseRequest, r.id, { status, decidedById: user.id, decidedAt: () => 'now()' })
      const said = ({ DONE: '{name} closed: {title}', APPROVED: '{name} said yes to: {title}', DECLINED: '{name} said no to: {title}' } as const)[status]
      const stillHere = (await this.access.membersOf(h.id, tx)).some((m) => m.id === r.authorId)
      const text = { t: said, p: { name: user.name, title: r.title } }
      await this.history.record(tx, { houseId: h.id, actorId: user.id, money: r.amountPaisa !== null, text, tell: stillHere ? { who: [r.authorId], title: text, link: `/requests?open=${r.id}` } : undefined })
    })
  }
}
