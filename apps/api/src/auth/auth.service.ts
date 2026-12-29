import { Injectable, type OnModuleInit } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { User as Person } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { Repository, type EntityManager } from 'typeorm'
import { invalid } from '../common/validation.ts'
import { config } from '../config.ts'
import { DEMO_PEOPLE } from '../demo.ts'
import { HttpError, conflict, notFound } from '../lib/errors.ts'
import { NotificationsService } from '../notifications/notifications.service.ts'
import { User } from '../users/user.entity.ts'
import { ChangePasswordDto, LoginDto, RegisterDto } from './auth.dto.ts'
import { hashPassword, verifyPassword } from './password.ts'
import { SessionsService } from './sessions.service.ts'

const personIn = ({ id, name, email, language }: User): Person => ({ id, name, email, language })

function deviceName(agent = ''): string {
  const browser = /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'a browser'
  const system = /iPhone|iPad/.test(agent) ? 'iPhone or iPad' : /Android/.test(agent) ? 'Android' : /Mac OS/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : null
  return system ? `${browser} on ${system}` : browser
}

@Injectable()
export class AuthService implements OnModuleInit {
  private decoy!: string
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly sessions: SessionsService,
    private readonly notifications: NotificationsService,
  ) {}

  async onModuleInit() {
    this.decoy = await hashPassword('no account uses this')
  }

  async register(input: RegisterDto, req: Request, res: Response): Promise<Person> {
    const passwordHash = await hashPassword(input.password)
    return this.users.manager.transaction(async (tx) => {
      const added = await tx.createQueryBuilder().insert().into(User).values({ email: input.email, name: input.name, passwordHash }).orIgnore().returning('id').execute()
      if (!added.raw.length) throw conflict('That email already has an account', { email: 'Already registered. Sign in instead.' })
      const user = await tx.findOneByOrFail(User, { id: added.raw[0].id })
      await this.notifications.send(tx, [user.id], { title: { t: 'Welcome to SiteCord, {name}', p: { name: user.name.split(' ')[0]! } }, body: { t: 'Updates from your houses will appear here the moment they happen.' } })
      await this.sessions.start(tx, req, res, user.id)
      return personIn(user)
    })
  }

  async login(input: LoginDto, req: Request, res: Response): Promise<Person> {
    const user = await this.users.findOne({ where: { email: input.email }, select: { id: true, name: true, email: true, language: true, passwordHash: true } })
    // Unknown emails take as long as wrong passwords, so timing doesn't reveal who has an account.
    const ok = await verifyPassword(input.password, user?.passwordHash ?? this.decoy)
    if (!user || !ok) throw new HttpError(401, 'BAD_CREDENTIALS', 'That email and password don’t match')
    return this.signIn(user, req, res)
  }

  async demo(key: string, req: Request, res: Response): Promise<Person> {
    const person = config.demo && DEMO_PEOPLE.find((p) => p.key === key)
    if (!person) throw notFound()
    const user = await this.users.findOneBy({ email: person.email })
    if (!user) throw notFound('Demo data is not loaded')
    return this.signIn(user, req, res)
  }

  private async signIn(user: User, req: Request, res: Response): Promise<Person> {
    await this.users.manager.transaction(async (tx) => {
      await this.announce(tx, user.id, req.headers['user-agent'])
      await this.sessions.start(tx, req, res, user.id)
    })
    return personIn(user)
  }

  /** Tells someone's other devices about a new sign-in. */
  private async announce(tx: EntityManager, userId: string, agent?: string): Promise<void> {
    if (await this.sessions.hasAny(tx, userId)) await this.notifications.send(tx, [userId], { title: { t: 'New sign-in to your account' }, body: { t: 'Signed in with {device}.', p: { device: deviceName(agent) } } })
  }

  async setLanguage(userId: string, language: Person['language']): Promise<void> {
    await this.users.update(userId, { language })
  }

  /** A new password signs out every other device, in case someone else knew the old one. Returns the sessions that ended. */
  async changePassword(userId: string, sessionHash: string, input: ChangePasswordDto): Promise<string[]> {
    const found = await this.users.findOneOrFail({ where: { id: userId }, select: { id: true, passwordHash: true } })
    if (!(await verifyPassword(input.current, found.passwordHash))) throw invalid({ current: 'That is not your current password' })
    const passwordHash = await hashPassword(input.next)
    return this.users.manager.transaction(async (tx) => {
      await tx.update(User, userId, { passwordHash })
      return this.sessions.endOthers(tx, userId, sessionHash)
    })
  }
}
