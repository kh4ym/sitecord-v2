import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { can, mayIn, reports, type Doing, type HouseSummary, type Member, type Permission, type Skill } from '@sitecord/shared'
import { In, IsNull, Repository, type EntityManager } from 'typeorm'
import { forbidden, notFound } from '../lib/errors.ts'
import { HouseMember, currentMembers } from './house-member.entity.ts'

/** What someone may see of a house, given their role in it. */
function summaryFor({ house: h, role, trade, scopes }: HouseMember, others: Doing[]): HouseSummary {
  return {
    id: h.id,
    name: h.name,
    area: h.area,
    city: h.city,
    widthFt: h.widthFt,
    depthFt: h.depthFt,
    floors: h.floors,
    stageIndex: h.stageIndex,
    stageProgress: h.stageProgress,
    percent: h.percent,
    startSet: h.startSet,
    setupHidden: h.setupHidden,
    forClient: h.forClient,
    skipInspector: h.skipInspector,
    selfRun: h.selfRun,
    budgetPaisa: can(role, 'viewBudget') ? h.budgetPaisa : null,
    site: h.siteLat === null || h.siteLng === null ? null : { lat: h.siteLat, lng: h.siteLng },
    role,
    trade,
    trades: reports({ role, trade, scopes }, h, others),
  }
}

@Injectable()
export class HouseAccess {
  constructor(@InjectRepository(HouseMember) private readonly members: Repository<HouseMember>) {}

  /** The house, if this person belongs to it and their role allows the action. Outsiders get "not found". */
  async check(userId: string, houseId: string, permission: Permission): Promise<HouseSummary> {
    return this.allow(await this.members.findOne({ where: { houseId, userId, removedAt: IsNull(), house: { archivedAt: IsNull() } }, relations: { house: true } }), permission, this.members.manager)
  }

  /**
   * The same check inside a change's own transaction, because someone may have been removed a moment ago.
   * Changes that depend on the house staying as it is also lock it, so they take turns.
   */
  async enter(tx: EntityManager, userId: string, houseId: string, permission: Permission, { lock = false } = {}): Promise<HouseSummary> {
    const found = tx
      .createQueryBuilder(HouseMember, 'm')
      .innerJoinAndSelect('m.house', 'h', 'h.archivedAt IS NULL')
      .where('m.houseId = :houseId AND m.userId = :userId AND m.removedAt IS NULL', { houseId, userId })
    if (lock) found.setLock('pessimistic_write', undefined, ['h'])
    return this.allow(await found.getOne(), permission, tx)
  }

  private async allow(member: HouseMember | null, permission: Permission, db: EntityManager): Promise<HouseSummary> {
    if (!member) throw notFound('House not found')
    const [house] = (await this.summaries([member], db)) as [HouseSummary]
    if (!mayIn(house, permission)) throw forbidden(can(house.role, permission) ? 'Only the people doing the work can report it' : undefined)
    return house
  }

  /** What each of these people sees of their house. What an owner reports depends on who else is there, so that is looked up once for all. */
  async summaries(mine: HouseMember[], db: EntityManager = this.members.manager): Promise<HouseSummary[]> {
    const depends = mine.filter((m) => m.role === 'OWNER' && m.house.selfRun).map((m) => m.houseId)
    const hired = depends.length ? await db.findBy(HouseMember, { houseId: In(depends), role: 'CONTRACTOR', removedAt: IsNull() }) : []
    return mine.map((m) => summaryFor(m, hired.filter((c) => c.houseId === m.houseId)))
  }

  contractors(houseId: string, tx: EntityManager = this.members.manager): Promise<HouseMember[]> {
    return tx.findBy(HouseMember, { houseId, role: 'CONTRACTOR', removedAt: IsNull() })
  }

  /** The people who report this kind of work, and the owner, who follows it. */
  async concernedBy(h: HouseSummary, trade: Skill, tx: EntityManager): Promise<string[]> {
    const all = await currentMembers(tx, h.id)
    return all.filter((m) => m.role === 'OWNER' || reports(m, h, all).includes(trade)).map((m) => m.userId)
  }

  async membersOf(houseId: string, tx: EntityManager = this.members.manager): Promise<Member[]> {
    return (await currentMembers(tx, houseId)).map((m) => ({ id: m.userId, name: m.user.name, role: m.role, trade: m.trade, scopes: m.scopes, joinedAt: m.joinedAt as unknown as string }))
  }
}
