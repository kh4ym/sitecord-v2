import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { englishCity, type Inspector as InspectorSeen, type InspectorProfile, type User } from '@sitecord/shared'
import { Repository } from 'typeorm'
import { addOnce } from '../db/data-source.ts'
import { HistoryService } from '../history/history.service.ts'
import { HouseAccess } from '../houses/house-access.service.ts'
import { conflict, notFound } from '../lib/errors.ts'
import { NotificationsService } from '../notifications/notifications.service.ts'
import { Inspector } from './inspector.entity.ts'
import { JoinRequest } from './join-request.entity.ts'
import { InspectorProfileDto } from './people.dto.ts'
import { PeopleService } from './people.service.ts'

@Injectable()
export class InspectorsService {
  constructor(
    @InjectRepository(Inspector) private readonly inspectors: Repository<Inspector>,
    private readonly people: PeopleService,
    private readonly access: HouseAccess,
    private readonly history: HistoryService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Inspectors who chose to be listed, in one city or everywhere, the most experienced first. */
  async search(typed: string): Promise<InspectorSeen[]> {
    const city = englishCity(typed.trim().slice(0, 60))
    const found = this.inspectors.createQueryBuilder('i').innerJoinAndSelect('i.user', 'u').where('i.listed').orderBy('i.years', 'DESC').addOrderBy('u.name').limit(100)
    if (city) found.andWhere('lower(i.city) = lower(:city)', { city })
    return (await found.getMany()).map((i) => ({ id: i.userId, name: i.user.name, city: i.city, years: i.years, feePaisa: i.feePaisa, licence: i.licence, about: i.about }))
  }

  async profile(userId: string): Promise<InspectorProfile | null> {
    const found = await this.inspectors.findOneBy({ userId })
    if (!found) return null
    const { userId: _, ...profile } = found
    return profile
  }

  async save(userId: string, profile: InspectorProfileDto): Promise<InspectorProfile> {
    await this.inspectors.upsert({ ...profile, userId }, ['userId'])
    return profile
  }

  /** The owner asks someone from the list. It is up to them to say yes. */
  async ask(user: User, houseId: string, target: string, note: string): Promise<void> {
    await this.inspectors.manager.transaction(async (tx) => {
      const h = await this.access.enter(tx, user.id, houseId, 'managePeople', { lock: true })
      const i = await tx.findOne(Inspector, { where: { userId: target, listed: true }, relations: { user: true } })
      if (!i) throw notFound('That inspector is no longer listed')
      await this.people.checkCanJoin(tx, h.id, target, 'INSPECTOR')
      if (!(await addOnce(tx, JoinRequest, { houseId: h.id, userId: target, role: 'INSPECTOR', awaiting: 'PERSON', note: note || null }))) throw conflict('You have already asked them')
      await this.history.record(tx, { houseId: h.id, actorId: user.id, text: { t: '{name} asked {person} to inspect', p: { name: user.name, person: i.user.name } } })
      await this.notifications.send(tx, [target], { title: { t: '{name} would like you to inspect a house', p: { name: user.name } }, body: { t: '{house}, {$city}', p: { house: h.name, city: h.city } }, link: '/' })
    })
  }
}
