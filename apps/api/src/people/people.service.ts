import { randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { can, titleOf, workOf, type Decision, type Doing, type InviteInfo, type Join, type Key, type Msg, type Role, type StayAs, type User } from '@sitecord/shared'
import { IsNull, LessThan, MoreThan, Repository, type EntityManager, type FindOptionsWhere } from 'typeorm'
import { HouseEvent } from '../history/house-event.entity.ts'
import { HistoryService } from '../history/history.service.ts'
import { HouseAccess } from '../houses/house-access.service.ts'
import { HouseMember } from '../houses/house-member.entity.ts'
import { House } from '../houses/house.entity.ts'
import { StepsService } from '../houses/steps.service.ts'
import { conflict, forbidden, notFound } from '../lib/errors.ts'
import { LiveService } from '../live/live.service.ts'
import { Cost } from '../money/cost.entity.ts'
import { NotificationsService } from '../notifications/notifications.service.ts'
import { Invite } from './invite.entity.ts'
import { JoinRequest } from './join-request.entity.ts'
import { AnswerJoinDto, DoingDto, InviteDto } from './people.dto.ts'

const DAY = 86_400_000
const inDays = (n: number) => new Date(Date.now() + n * DAY)

// What someone did decides whether they can inspect, not the role they were once given by mistake.
// This is read from the permanent history, which nobody can tidy up afterwards.
const BUILT: Key[] = ['{name} added the house', '{name} handed the house to {person}', '{name} posted an update. {note}', '{name} posted an update. Finished: {$steps}', '{name} posted new photos', '{name} finished: {$steps}', '{name} added a cost: {what}, {#money}']
const INSPECTED: Key[] = ['{name} checked and passed: {$steps}', '{name} asked for a fix: {$steps}. {note}']

const sameWork = (a: Pick<Doing, 'trade' | 'scopes'>, b: Pick<Doing, 'trade' | 'scopes'>) => a.trade === b.trade && String(a.scopes) === String(b.scopes)

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(JoinRequest) private readonly joins: Repository<JoinRequest>,
    @InjectRepository(Invite) private readonly invites: Repository<Invite>,
    private readonly access: HouseAccess,
    private readonly history: HistoryService,
    private readonly notifications: NotificationsService,
    private readonly live: LiveService,
    private readonly steps: StepsService,
  ) {}

  /** Refuses people who can't take this role here. Inspectors must never have worked on the house. */
  async checkCanJoin(tx: EntityManager, houseId: string, userId: string, role: Role): Promise<void> {
    const now = await tx.findOneBy(HouseMember, { houseId, userId, removedAt: IsNull() })
    // Someone already helping on the house can still become its owner.
    if (now && (role !== 'OWNER' || now.role === 'OWNER')) throw conflict('Already part of this house')
    const inspects = role === 'INSPECTOR'
    const did = await tx
      .createQueryBuilder(HouseEvent, 'e')
      .where('e.houseId = :houseId AND e.actorId = :userId', { houseId, userId })
      .andWhere("((e.msg IS NULL AND :inspects) OR e.msg->>'t' IN (:...disqualifying))", { inspects, disqualifying: inspects ? BUILT : INSPECTED })
      .getExists()
    if (did) throw conflict('An inspector has to be independent, so nobody can both build and inspect the same house')
  }

  /** The link for a role, reused while it has at least a few days left. */
  async invite(user: User, houseId: string, asked: InviteDto): Promise<string> {
    const { role } = asked
    const work = workOf(asked)
    return this.invites.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'managePeople', { lock: true })
      const open = (await tx.findBy(Invite, { houseId: h.id, role, expiresAt: MoreThan(inDays(3)) })).find((i) => sameWork(i, work))
      if (open) return open.token
      const token = randomBytes(12).toString('base64url')
      await tx.insert(Invite, { token, houseId: h.id, role, ...work, createdById: user.id, expiresAt: inDays(14) })
      return token
    })
  }

  private async findInvite(db: EntityManager, token: string): Promise<Invite> {
    const invite = await db.findOne(Invite, { where: { token, expiresAt: MoreThan(new Date()), house: { archivedAt: IsNull() } }, relations: { house: true, createdBy: true } })
    if (!invite) throw notFound('This invite has expired. Ask for a new link.')
    return invite
  }

  async readInvite(token: string): Promise<InviteInfo> {
    const { house, role, trade, scopes, createdBy } = await this.findInvite(this.invites.manager, token)
    return { houseName: house.name, city: house.city, role, trade, scopes, invitedBy: createdBy.name }
  }

  /** Opening a link only asks to join. The owner still has to say yes. */
  async askToJoin(user: User, token: string): Promise<void> {
    await this.joins.manager.transaction(async (tx) => {
      const { houseId, role, trade, scopes } = await this.findInvite(tx, token)
      await tx.findOne(House, { where: { id: houseId }, lock: { mode: 'pessimistic_write' } })
      await this.checkCanJoin(tx, houseId, user.id, role)
      // The house is locked, so there is at most one request to replace.
      const waiting = await tx.findOneBy(JoinRequest, { houseId, userId: user.id, status: 'PENDING' })
      if (waiting?.role === role && sameWork(waiting, { trade, scopes })) return
      if (waiting) await tx.update(JoinRequest, waiting.id, { role, trade, scopes, awaiting: 'OWNER' })
      else await tx.insert(JoinRequest, { houseId, userId: user.id, role, trade, scopes, awaiting: 'OWNER' })
      await this.history.record(tx, {
        houseId,
        actorId: user.id,
        text: { t: '{name} asked to join as {~role}', p: { name: user.name, role: titleOf({ role, trade }) } },
        tell: { who: 'managePeople', title: { t: '{name} wants to join', p: { name: user.name } }, body: { t: 'As {~role}', p: { role: titleOf({ role, trade }) } }, link: '/people' },
      })
    })
  }

  /** What is waiting for an answer: for one person, or on one house. */
  async waiting(where: FindOptionsWhere<JoinRequest>): Promise<Join[]> {
    const found = await this.joins.find({ where: { ...where, status: 'PENDING', house: { archivedAt: IsNull() } }, relations: { house: true, user: true }, order: { createdAt: 'DESC' } })
    return found.map((j) => ({
      id: j.id,
      houseId: j.houseId,
      houseName: j.house.name,
      city: j.house.city,
      person: j.user.name,
      role: j.role,
      trade: j.trade,
      scopes: j.scopes,
      awaiting: j.awaiting,
      note: j.note,
      createdAt: j.createdAt as unknown as string,
    }))
  }

  async answer(user: User, id: string, { accept, role, trade, scopes, stayAs }: AnswerJoinDto): Promise<void> {
    await this.joins.manager.transaction(async (tx) => {
      const answered = () => notFound('That has already been answered')
      // Answers for one house take turns, so it can never end up with two owners. The house is always locked before the request.
      const before = await tx.findOneBy(JoinRequest, { id })
      if (!before) throw answered()
      const house = await tx.findOneOrFail(House, { where: { id: before.houseId }, lock: { mode: 'pessimistic_write' } })
      const j = await tx.createQueryBuilder(JoinRequest, 'j').innerJoinAndSelect('j.user', 'u').where("j.id = :id AND j.status = 'PENDING'", { id }).setLock('pessimistic_write', undefined, ['j']).getOne()
      if (!j) throw answered()
      const owner = (await this.access.membersOf(house.id, tx)).find((m) => m.role === 'OWNER')!
      const isOwner = owner.id === user.id
      const isPerson = j.userId === user.id
      if (!isOwner && !isPerson) throw answered()
      // Only the side being asked can say yes. Either side can call it off.
      if (accept && !(j.awaiting === 'OWNER' ? isOwner : isPerson)) throw forbidden('The other person has to answer this')
      // The yes has to be for the role and the work on the screen. Giving a house away always names it.
      if (accept && ((role ?? (j.role === 'OWNER' ? null : j.role)) !== j.role || (trade !== undefined && trade !== j.trade) || (scopes !== undefined && String(scopes) !== String(j.scopes)))) throw conflict('This request has just changed. Look at it again.')
      const status: Decision = accept ? 'APPROVED' : 'DECLINED'
      await tx.update(JoinRequest, j.id, { status })
      if (accept) {
        await this.checkCanJoin(tx, house.id, j.userId, j.role)
        await tx.upsert(HouseMember, { houseId: house.id, userId: j.userId, role: j.role, trade: j.trade, scopes: j.scopes, joinedAt: () => 'now()', removedAt: null }, ['houseId', 'userId'])
        if (j.role === 'CONTRACTOR') await this.startWork(tx, house, j)
        if (j.role === 'OWNER') await this.handOver(tx, house.id, owner, { id: j.userId, name: j.user.name }, stayAs)
      }
      const other = isOwner && !isPerson ? j.userId : owner.id
      const p = { name: j.user.name, role: titleOf(j) }
      if (!accept || j.role !== 'OWNER') await this.history.record(tx, { houseId: house.id, actorId: user.id, text: { t: accept ? '{name} joined as {~role}' : '{name} will not be joining as {~role}', p } })
      const inHouse = accept || other === owner.id
      await this.notifications.send(tx, [other], {
        houseId: house.id,
        title: isOwner ? { t: accept ? 'Welcome to {house}' : '{house} is not adding you right now', p: { house: house.name } } : { t: accept ? '{name} said yes' : '{name} said no', p: { name: j.user.name } },
        link: inHouse ? `/h/${house.id}${other === owner.id ? '/people' : ''}` : undefined,
      })
      await this.live.publish(tx, [user.id, other], { type: 'house.changed', houseId: house.id })
    })
  }

  /** Settles who reports what once a contractor's work is known. */
  private async startWork(tx: EntityManager, house: Pick<House, 'id' | 'floors' | 'percent'>, { trade, scopes }: Pick<Doing, 'trade' | 'scopes'>): Promise<void> {
    // Given everything, the contractor reports it all. Given part of it, the owner keeps the rest until someone is hired for it.
    if (trade === 'OVERALL') await tx.update(House, house.id, { selfRun: scopes !== null })
    else await this.steps.addFor(tx, house, trade!)
  }

  /** The owner changes what a contractor does here. What they already reported stays. */
  async changeWork(user: User, houseId: string, target: string, change: DoingDto): Promise<void> {
    await this.joins.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'managePeople', { lock: true })
      const m = await tx.findOne(HouseMember, { where: { houseId: h.id, userId: target, role: 'CONTRACTOR', removedAt: IsNull() }, relations: { user: true } })
      if (!m) throw notFound('They are not a contractor on this house')
      const work = workOf({ role: 'CONTRACTOR', ...change })
      if (sameWork(m, work)) return
      await tx.update(HouseMember, { houseId: h.id, userId: target }, work)
      await this.startWork(tx, h, work)
      const text: Msg = { t: '{name} changed what {person} does: {~role}', p: { name: user.name, person: m.user.name, role: titleOf({ role: 'CONTRACTOR', ...work }) } }
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text, tell: { who: [target], title: text, link: '/build' } })
    })
  }

  /** Gives the house to its real owner. Whoever set it up stays on in the role they chose. */
  private async handOver(tx: EntityManager, houseId: string, from: { id: string; name: string }, to: { id: string; name: string }, stayAs: StayAs): Promise<void> {
    await tx.update(HouseMember, { houseId, userId: from.id }, { role: stayAs, ...workOf({ role: stayAs }) })
    // A contractor's own costs were never approved by anyone else, so the new owner decides them.
    if (stayAs !== 'LOCAL_REP') await tx.update(Cost, { houseId, addedById: from.id, decidedById: from.id, status: 'APPROVED' }, { status: 'PENDING', decidedById: null, decidedAt: null })
    await tx.update(House, houseId, { forClient: false, selfRun: false })
    await tx.delete(Invite, { houseId, role: 'OWNER' })
    await tx.update(JoinRequest, { houseId, role: 'OWNER', status: 'PENDING' }, { status: 'DECLINED' })
    await this.history.record(tx, { houseId, actorId: from.id, text: { t: '{name} handed the house to {person}', p: { name: from.name, person: to.name } } })
  }

  /** Someone leaves, or the owner removes them. */
  async remove(user: User, houseId: string, target: string): Promise<void> {
    await this.joins.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'viewHouse', { lock: true })
      if (target !== user.id && !can(h.role, 'managePeople')) throw forbidden()
      const m = await tx.findOne(HouseMember, { where: { houseId: h.id, userId: target, removedAt: IsNull() }, relations: { user: true } })
      if (!m || m.role === 'OWNER') throw conflict('The owner cannot be removed')
      await tx.update(HouseMember, { houseId: h.id, userId: target }, { removedAt: () => 'now()' })
      const { name } = m.user
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text: target === user.id ? { t: '{name} left the house', p: { name } } : { t: '{name} removed {person}', p: { name: user.name, person: name } } })
      if (target !== user.id) await this.notifications.send(tx, [target], { title: { t: 'You are no longer part of {house}', p: { house: h.name } } })
      await this.live.publish(tx, [target], { type: 'house.changed', houseId: h.id })
    })
  }

  async clearExpiredInvites(): Promise<void> {
    await this.invites.delete({ expiresAt: LessThan(new Date()) })
  }
}
