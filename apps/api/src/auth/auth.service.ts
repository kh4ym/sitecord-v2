import { Injectable, type OnModuleInit } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { CodeSent, SignInOptions, User as Person } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { IsNull, LessThan, Repository, type EntityManager } from 'typeorm'
import { invalid } from '../common/validation.ts'
import { config } from '../config.ts'
import { DEMO_PEOPLE } from '../demo.ts'
import { HttpError, conflict, forbidden, notFound } from '../lib/errors.ts'
import { NotificationsService } from '../notifications/notifications.service.ts'
import { User } from '../users/user.entity.ts'
import { ChangePasswordDto, CodeDto, LoginDto, RegisterDto, ResetDto } from './auth.dto.ts'
import { CodesService, hashOf, newToken } from './codes.service.ts'
import { EmailCode } from './email-code.entity.ts'
import type { GooglePerson } from './google.service.ts'
import { MailService } from './mail.service.ts'
import { PasswordReset } from './password-reset.entity.ts'
import { hashPassword, verifyPassword } from './password.ts'
import { SessionsService } from './sessions.service.ts'

const taken = () => conflict('That email already has an account', { email: 'Already registered. Sign in instead.' })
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
    private readonly mail: MailService,
    private readonly codes: CodesService,
  ) {}

  async onModuleInit() {
    this.decoy = await hashPassword('no account uses this')
  }

  options(): SignInOptions {
    return { google: config.google !== null, email: this.mail.on }
  }

  async register(input: RegisterDto, req: Request, res: Response): Promise<Person | CodeSent> {
    const passwordHash = await hashPassword(input.password)
    if (!this.mail.on) return this.add({ email: input.email, name: input.name, passwordHash }, req, res)
    if (await this.users.existsBy({ email: input.email })) throw taken()
    return this.codes.send({ email: input.email, name: input.name, passwordHash })
  }

  private add(person: Pick<User, 'email' | 'name'> & Partial<User>, req: Request, res: Response): Promise<Person> {
    return this.users.manager.transaction(async (tx) => {
      const added = await tx.createQueryBuilder().insert().into(User).values(person).orIgnore().returning('id').execute()
      if (!added.raw.length) throw taken()
      const user = await tx.findOneByOrFail(User, { id: added.raw[0].id })
      await this.notifications.send(tx, [user.id], { title: { t: 'Welcome to SiteCord, {name}', p: { name: user.name.split(' ')[0]! } }, body: { t: 'Updates from your houses will appear here the moment they happen.' } })
      await this.sessions.start(tx, req, res, user.id)
      return personIn(user)
    })
  }

  async login(input: LoginDto, req: Request, res: Response): Promise<Person | CodeSent> {
    const user = await this.users.findOne({ where: { email: input.email }, select: { id: true, name: true, email: true, language: true, passwordHash: true } })
    // Unknown emails take as long as wrong passwords, so timing doesn't reveal who has an account.
    const ok = await verifyPassword(input.password, user?.passwordHash ?? this.decoy)
    if (!user?.passwordHash || !ok) throw new HttpError(401, 'BAD_CREDENTIALS', 'That email and password don’t match')
    return this.mail.on ? this.codes.send({ email: user.email, userId: user.id }) : this.signIn(user, req, res)
  }

  /** The code was right: an existing account signs in, and a new one is created only now. */
  async finishWithCode({ token, code }: CodeDto, req: Request, res: Response): Promise<Person> {
    const { userId, email, name, passwordHash } = await this.codes.use(token, code)
    if (!userId) return this.add({ email, name: name!, passwordHash, verifiedAt: new Date() }, req, res)
    await this.users.update({ id: userId, verifiedAt: IsNull() }, { verifiedAt: new Date() })
    return this.signIn(await this.users.findOneByOrFail({ id: userId }), req, res)
  }

  sendCodeAgain(token: string): Promise<void> {
    return this.codes.sendAgain(token)
  }

  /** Emails a link for a new password, if someone has this account. Nothing in the answer says whether they do. */
  async forgot(email: string, origin: string): Promise<void> {
    if (!this.mail.on) throw notFound()
    const user = await this.users.findOneBy({ email })
    if (!user) return
    const token = newToken()
    await this.users.manager.insert(PasswordReset, { tokenHash: hashOf(token), userId: user.id, expiresAt: new Date(Date.now() + 30 * 60_000) })
    // Not waited for: a slower answer would give the account away. Problems are in the log.
    void this.mail
      .send({
        to: email,
        subject: 'Choose a new SiteCord password',
        en: "Use this link to choose a new password. It works once, for 30 minutes. If you didn't ask for it, you can ignore this email.",
        ur: 'نیا پاس ورڈ رکھنے کے لیے یہ لنک کھولیں۔ یہ ایک بار، 30 منٹ تک چلتا ہے۔ اگر آپ نے نہیں مانگا تو اسے چھوڑ دیں۔',
        // After the #, so the secret part never reaches a server log.
        link: { url: `${origin}/reset#${token}`, en: 'Choose a new password', ur: 'نیا پاس ورڈ رکھیں' },
      })
      .catch(() => {})
  }

  /** Sets the new password, signs out every device in case someone else was in, and signs this one in. */
  async reset({ token, password }: ResetDto, req: Request, res: Response): Promise<{ user: Person; ended: string[] }> {
    const passwordHash = await hashPassword(password)
    return this.users.manager.transaction(async (tx) => {
      const link = await tx.createQueryBuilder(PasswordReset, 'r').where('r.tokenHash = :hash AND r.expiresAt > now()', { hash: hashOf(token) }).setLock('pessimistic_write').getOne()
      if (!link) throw notFound('This link has run out or was already used. Ask for a new one.')
      const { userId } = link
      await tx.delete(PasswordReset, { userId })
      await tx.delete(EmailCode, { userId })
      await tx.update(User, userId, { passwordHash, verifiedAt: new Date() })
      const ended = await this.sessions.endAll(tx, userId)
      await this.sessions.start(tx, req, res, userId)
      return { user: personIn(await tx.findOneByOrFail(User, { id: userId })), ended }
    })
  }

  /** Signs in with Google, joining it to an account with the same email. Returns any sessions that ended. */
  async withGoogle(g: GooglePerson, req: Request, res: Response): Promise<string[]> {
    const known = (await this.users.findOneBy({ googleId: g.sub })) ?? (await this.users.findOneBy({ email: g.email }))
    if (!known) {
      await this.add({ email: g.email, name: g.name, googleId: g.sub, verifiedAt: new Date() }, req, res)
      return []
    }
    const ended = await this.users.manager.transaction(async (tx) => {
      const { googleId, verifiedAt } = await tx.findOneOrFail(User, { where: { id: known.id }, select: { id: true, googleId: true, verifiedAt: true } })
      if (googleId === g.sub) return []
      // This email now belongs to a different Google account than the one that joined before.
      if (googleId) throw forbidden()
      // Nobody ever proved this email, so whoever chose its password may not be its owner. That password stops working.
      const doubtful = !verifiedAt
      await tx.update(User, known.id, { googleId: g.sub, verifiedAt: verifiedAt ?? new Date(), ...(doubtful && { passwordHash: null }) })
      return doubtful ? this.sessions.endAll(tx, known.id) : []
    })
    await this.signIn(known, req, res)
    return ended
  }

  async clearOld(): Promise<void> {
    await this.codes.clearOld()
    await this.users.manager.delete(PasswordReset, { expiresAt: LessThan(new Date()) })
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
    if (!found.passwordHash) throw invalid({ current: 'You sign in with Google, so there is no password yet' })
    if (!(await verifyPassword(input.current, found.passwordHash))) throw invalid({ current: 'That is not your current password' })
    const passwordHash = await hashPassword(input.next)
    return this.users.manager.transaction(async (tx) => {
      await tx.update(User, userId, { passwordHash })
      await tx.delete(PasswordReset, { userId })
      return this.sessions.endOthers(tx, userId, sessionHash)
    })
  }
}
