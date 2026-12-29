import { Injectable } from '@nestjs/common'
import { InjectEntityManager } from '@nestjs/typeorm'
import { can, type HomeFeed, type HouseSummary, type Key, type Msg, type Text } from '@sitecord/shared'
import { EntityManager, In, IsNull, Not } from 'typeorm'
import { HouseEvent } from '../history/house-event.entity.ts'
import { Cost } from '../money/cost.entity.ts'
import { JoinRequest } from '../people/join-request.entity.ts'
import { HouseRequest } from '../requests/house-request.entity.ts'
import { Task } from '../work/task.entity.ts'
import { HouseAccess } from './house-access.service.ts'

const ASKS: Record<string, Key> = { APPROVAL: '{name} needs a yes or no', PROBLEM: 'Problem from {name}', QUESTION: 'Question from {name}' }
const step = (title: string): Msg => ({ t: '{$steps}', p: { steps: title } })

/** The first screen of a house: what needs this person, then what happened lately. */
@Injectable()
export class HomeService {
  constructor(
    @InjectEntityManager() private readonly db: EntityManager,
    private readonly access: HouseAccess,
  ) {}

  async feed(userId: string, h: HouseSummary): Promise<HomeFeed> {
    const waiting: HomeFeed['waiting'] = []
    const add = (key: string, title: Text, detail: Msg, link: string) => waiting.push({ key, title, detail, link })
    // Finished by someone, and not yet looked at by an inspector.
    const toCheck = { houseId: h.id, removedAt: IsNull(), needsCheck: true, doneAt: Not(IsNull()), doneById: Not(IsNull()), passed: IsNull() }

    if (can(h.role, 'decide')) {
      for (const j of await this.db.find(JoinRequest, { where: { houseId: h.id, status: 'PENDING', awaiting: 'OWNER' }, relations: { user: true }, order: { createdAt: 'ASC' } }))
        add(j.id, { t: '{name} wants to join', p: { name: j.user.name } }, { t: 'Say yes or no' }, 'people')
      for (const c of await this.db.find(Cost, { where: { houseId: h.id, status: 'PENDING' }, relations: { addedBy: true }, order: { createdAt: 'ASC' } }))
        add(c.id, c.what, { t: 'Cost to approve, from {name}', p: { name: c.addedBy.name } }, 'money')
      // Steps can only be checked if there is someone to check them.
      if (!h.skipInspector && !h.forClient && !(await this.access.membersOf(h.id)).some((m) => m.role === 'INSPECTOR') && !(await this.db.existsBy(JoinRequest, { houseId: h.id, status: 'PENDING', role: 'INSPECTOR' }))) {
        const n = await this.db.countBy(Task, toCheck)
        if (n) add('inspector', { t: 'Find an inspector' }, { t: 'Steps waiting to be checked: {n}', p: { n } }, 'people?inspectors=1')
      }
    }
    if (can(h.role, 'check'))
      for (const s of await this.db.find(Task, { where: toCheck, order: { doneAt: 'ASC' } })) add(s.id, step(s.title), { t: 'Ready for you to check' }, 'build')
    if (h.trades.length)
      for (const s of await this.db.findBy(Task, { houseId: h.id, trade: In([...h.trades]), removedAt: IsNull(), passed: false, doneAt: IsNull() })) add(s.id, step(s.title), { t: 'Needs fixing: {note}', p: { note: s.checkNote! } }, 'build')
    for (const r of await this.requestsFor(userId, h)) add(r.id, r.title, r.mine ? { t: '{name} replied', p: { name: r.answered! } } : { t: ASKS[r.kind]!, p: { name: r.name } }, `requests?open=${r.id}`)

    const recent = await this.db.find(HouseEvent, { where: { houseId: h.id, ...(!can(h.role, 'viewBudget') && { aboutMoney: false }) }, order: { id: 'DESC' }, take: 100 })
    return { waiting, recent: recent.map(({ id, text, msg, createdAt }) => ({ id: String(id), text, msg, createdAt: createdAt as unknown as string })) }
  }

  /** Approvals wait for the owner. A question or problem waits for everyone else until someone answers, then for whoever asked. */
  private requestsFor(userId: string, h: HouseSummary) {
    return this.db
      .createQueryBuilder(HouseRequest, 'r')
      .innerJoin('r.author', 'u')
      .leftJoin('r.messages', 'last', 'last.id = (SELECT m.id FROM request_messages m WHERE m.request_id = r.id ORDER BY m.created_at DESC LIMIT 1)')
      .leftJoin('last.author', 'a')
      .select(['r.id AS id', 'r.title AS title', 'r.kind AS kind', 'u.name AS name', 'a.name AS answered'])
      .addSelect('r.authorId = :userId', 'mine')
      .where("r.houseId = :houseId AND r.status = 'OPEN'", { houseId: h.id })
      .andWhere("CASE WHEN r.kind = 'APPROVAL' THEN :decides ELSE (r.authorId = :userId) = (coalesce(last.authorId, r.authorId) <> r.authorId) END", { userId, decides: can(h.role, 'decide') })
      .andWhere(can(h.role, 'viewMoney') ? 'true' : 'r.amountPaisa IS NULL')
      .orderBy("CASE WHEN r.kind = 'APPROVAL' THEN 0 ELSE 1 END")
      .addOrderBy('r.createdAt')
      .getRawMany<{ id: string; title: string; kind: string; name: string; answered: string | null; mine: boolean }>()
  }
}
