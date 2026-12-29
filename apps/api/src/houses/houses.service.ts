import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { canChangeFloors, defaultHouseName, plotProblem, uncovered, type ArchivedHouse, type House as FullHouse, type HouseSummary, type User } from '@sitecord/shared'
import { IsNull, Not, Repository } from 'typeorm'
import { invalid } from '../common/validation.ts'
import { addOnce } from '../db/data-source.ts'
import { HistoryService } from '../history/history.service.ts'
import { conflict, notFound } from '../lib/errors.ts'
import { NotificationsService } from '../notifications/notifications.service.ts'
import { HouseAccess } from './house-access.service.ts'
import { HouseMember } from './house-member.entity.ts'
import { CreateHouseDto, UpdateHouseDto } from './house.dto.ts'
import { House } from './house.entity.ts'
import { StepsService } from './steps.service.ts'

@Injectable()
export class HousesService {
  constructor(
    @InjectRepository(House) private readonly houses: Repository<House>,
    @InjectRepository(HouseMember) private readonly members: Repository<HouseMember>,
    private readonly access: HouseAccess,
    private readonly steps: StepsService,
    private readonly history: HistoryService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(userId: string): Promise<HouseSummary[]> {
    const mine = await this.members.find({ where: { userId, removedAt: IsNull(), house: { archivedAt: IsNull() } }, relations: { house: true }, order: { house: { createdAt: 'DESC' } } })
    return this.access.summaries(mine)
  }

  async archived(userId: string): Promise<ArchivedHouse[]> {
    const mine = await this.members.find({ where: { userId, role: 'OWNER', removedAt: IsNull(), house: { archivedAt: Not(IsNull()) } }, relations: { house: true }, order: { house: { archivedAt: 'DESC' } } })
    return mine.map(({ house: { id, name, city } }) => ({ id, name, city }))
  }

  async withMembers(house: HouseSummary): Promise<FullHouse> {
    return { ...house, members: await this.access.membersOf(house.id) }
  }

  async create(user: User, { name, ...h }: CreateHouseDto): Promise<void> {
    await this.houses.manager.transaction(async (tx) => {
      if (await addOnce(tx, House, { ...h, name: name || defaultHouseName(h.widthFt, h.depthFt, h.city) })) {
        await tx.insert(HouseMember, { houseId: h.id, userId: user.id, role: 'OWNER' })
        await this.steps.add(tx, h.id, h.floors)
        await this.history.record(tx, { houseId: h.id, actorId: user.id, text: { t: '{name} added the house', p: { name: user.name } } })
      } else if (!(await tx.existsBy(HouseMember, { houseId: h.id, userId: user.id, role: 'OWNER' }))) {
        throw conflict('That house could not be created. Reload and try again.')
      }
    })
  }

  async update(user: User, houseId: string, change: UpdateHouseDto): Promise<FullHouse> {
    const { site, startStage, ...plain } = change
    if (!Object.keys(change).length) throw invalid({ '': 'Nothing to change' })
    await this.houses.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'manageHouse', { lock: true })
      const wrong = (field: string, message: string) => invalid({ [field]: message }, message)

      const problem = plotProblem(change.widthFt ?? h.widthFt, change.depthFt ?? h.depthFt)
      if (problem) throw wrong('depthFt', problem)
      const floors = change.floors ?? h.floors
      const stage = startStage ?? h.stageIndex
      if (!canChangeFloors(h.stageIndex, h.floors, floors)) throw wrong('floors', 'The build has gone too far to change the number of floors')
      if (stage > floors + 3) throw wrong('startStage', 'That stage does not exist for this house')

      const hired = await this.access.contractors(h.id, tx)
      if ((change.selfRun && !uncovered(hired).length) || (startStage !== undefined && h.startSet && hired.length)) throw conflict('Your contractor reports the progress of this house')

      await tx.update(House, h.id, { ...plain, ...(site !== undefined && { siteLat: site?.lat ?? null, siteLng: site?.lng ?? null }), ...(startStage !== undefined && { startSet: true }) })
      if (floors !== h.floors) {
        if (!(await this.steps.changeFloors(tx, h.id, h.floors, floors))) throw wrong('floors', 'Work has already started on a floor you are removing')
        await this.steps.syncProgress(tx, h.id, floors)
      }
      if (startStage !== undefined) await this.steps.startFrom(tx, h.id, floors, startStage)
      const budget = change.budgetPaisa !== undefined && change.budgetPaisa !== h.budgetPaisa
      await this.history.record(tx, {
        houseId: h.id,
        actorId: user.id,
        money: budget,
        text: budget
          ? { t: '{name} set the budget to {#money}', p: { name: user.name, money: change.budgetPaisa! } }
          : { t: change.skipInspector ? '{name} chose to build without an inspector' : change.selfRun ? '{name} chose to run the work without a contractor' : '{name} updated the house details', p: { name: user.name } },
      })
    })
    return this.withMembers(await this.access.check(user.id, houseId, 'viewHouse'))
  }

  async archive(user: User, houseId: string): Promise<void> {
    await this.houses.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'manageHouse', { lock: true })
      await tx.update(House, h.id, { archivedAt: () => 'now()' })
      const others = (await this.access.membersOf(h.id, tx)).map((m) => m.id).filter((id) => id !== user.id)
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text: { t: '{name} archived the house', p: { name: user.name } } })
      await this.notifications.send(tx, others, { title: { t: '{house} was archived', p: { house: h.name } }, body: { t: '{name} can restore it at any time.', p: { name: user.name } } })
    })
  }

  async restore(user: User, houseId: string): Promise<void> {
    await this.houses.manager.transaction(async (tx) => {
      if (!(await tx.existsBy(HouseMember, { houseId, userId: user.id, role: 'OWNER', removedAt: IsNull() }))) throw notFound('House not found')
      const { affected } = await tx.update(House, { id: houseId, archivedAt: Not(IsNull()) }, { archivedAt: null })
      if (!affected) throw notFound('House not found')
      const { name } = await tx.findOneByOrFail(House, { id: houseId })
      const others = (await this.access.membersOf(houseId, tx)).map((m) => m.id).filter((id) => id !== user.id)
      await this.history.record(tx, { houseId, actorId: user.id, text: { t: '{name} restored the house', p: { name: user.name } } })
      await this.notifications.send(tx, others, { houseId, title: { t: '{house} is back', p: { house: name } }, link: `/h/${houseId}` })
    })
  }
}
