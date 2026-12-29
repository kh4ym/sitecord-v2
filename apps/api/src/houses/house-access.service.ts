import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { can, mayIn, type HouseSummary, type Member, type Permission } from '@sitecord/shared'
import { IsNull, Repository, type EntityManager } from 'typeorm'
import { forbidden, notFound } from '../lib/errors.ts'
import { HouseMember, currentMembers } from './house-member.entity.ts'

/** What someone may see of a house, given their role in it. */
export function summaryFor({ house: h, role }: HouseMember): HouseSummary {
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
  }
}

@Injectable()
export class HouseAccess {
  constructor(@InjectRepository(HouseMember) private readonly members: Repository<HouseMember>) {}

  /** The house, if this person belongs to it and their role allows the action. Outsiders get "not found". */
  async check(userId: string, houseId: string, permission: Permission): Promise<HouseSummary> {
    return this.allow(await this.members.findOne({ where: { houseId, userId, removedAt: IsNull(), house: { archivedAt: IsNull() } }, relations: { house: true } }), permission)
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
    return this.allow(await found.getOne(), permission)
  }

  private allow(member: HouseMember | null, permission: Permission): HouseSummary {
    if (!member) throw notFound('House not found')
    const house = summaryFor(member)
    if (!mayIn(house, permission)) throw forbidden(can(house.role, permission) ? 'Only the people doing the work can report it' : undefined)
    return house
  }

  async hasContractor(houseId: string, tx: EntityManager = this.members.manager): Promise<boolean> {
    return tx.existsBy(HouseMember, { houseId, role: 'CONTRACTOR', removedAt: IsNull() })
  }

  async membersOf(houseId: string, tx: EntityManager = this.members.manager): Promise<Member[]> {
    return (await currentMembers(tx, houseId)).map((m) => ({ id: m.userId, name: m.user.name, role: m.role, joinedAt: m.joinedAt as unknown as string }))
  }
}
