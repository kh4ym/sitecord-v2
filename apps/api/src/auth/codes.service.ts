import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { CodeSent } from '@sitecord/shared'
import { LessThan, MoreThan, Repository, type EntityManager } from 'typeorm'
import { invalid } from '../common/validation.ts'
import { HttpError, notFound } from '../lib/errors.ts'
import { EmailCode } from './email-code.entity.ts'
import { MailService } from './mail.service.ts'

const MINUTE = 60_000
const LASTS = 10 * MINUTE
const MAX_TRIES = 5
const MAX_SENDS = 3
/** Codes one address can be sent in an hour, so a stolen password can't be paired with endless guesses. */
const PER_HOUR = 10

export const hashOf = (...parts: string[]) => createHash('sha256').update(parts.join('.')).digest('hex')
export const newToken = () => randomBytes(32).toString('base64url')
const newCode = () => String(randomInt(1_000_000)).padStart(6, '0')
const expired = () => notFound('That code has run out. Sign in again for a new one.')

/** The six-digit codes that prove an email belongs to whoever is typing. The browser holds a secret token; both are needed. */
@Injectable()
export class CodesService {
  constructor(
    @InjectRepository(EmailCode) private readonly codes: Repository<EmailCode>,
    private readonly mail: MailService,
  ) {}

  async send(to: { email: string; userId?: string; name?: string; passwordHash?: string }): Promise<CodeSent> {
    if ((await this.codes.countBy({ email: to.email, createdAt: MoreThan(new Date(Date.now() - 60 * MINUTE)) })) >= PER_HOUR) throw new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Wait a few minutes and try again.')
    const [token, code] = [newToken(), newCode()]
    await this.codes.insert({ tokenHash: hashOf(token), codeHash: hashOf(token, code), email: to.email, userId: to.userId ?? null, name: to.name ?? null, passwordHash: to.passwordHash ?? null, expiresAt: new Date(Date.now() + LASTS) })
    await this.deliver(to.email, code, !to.userId)
    return { token, email: to.email }
  }

  async sendAgain(token: string): Promise<void> {
    const code = newCode()
    const { email, userId } = await this.codes.manager.transaction(async (tx) => {
      const waiting = await this.find(tx, token)
      if (waiting.sends >= MAX_SENDS || Date.now() - new Date(waiting.sentAt).getTime() < 30_000) throw new HttpError(429, 'RATE_LIMITED', 'Wait a little before asking for another code')
      // Guesses already used up still count, so asking again never buys more of them.
      await tx.update(EmailCode, waiting.tokenHash, { codeHash: hashOf(token, code), sends: waiting.sends + 1, sentAt: () => 'now()', expiresAt: new Date(Date.now() + LASTS) })
      return waiting
    })
    await this.deliver(email, code, !userId)
  }

  /** The person or new account this code belongs to. Each code works once. */
  async use(token: string, code: string): Promise<EmailCode> {
    // A wrong guess has to be remembered, so it is saved before the error is thrown.
    const { waiting, right } = await this.codes.manager.transaction(async (tx) => {
      const waiting = await this.find(tx, token)
      const right = timingSafeEqual(Buffer.from(waiting.codeHash), Buffer.from(hashOf(token, code)))
      if (right) await tx.delete(EmailCode, waiting.tokenHash)
      else await tx.update(EmailCode, waiting.tokenHash, { tries: waiting.tries + 1 })
      return { waiting, right }
    })
    if (!right) throw waiting.tries + 1 >= MAX_TRIES ? expired() : invalid({ code: 'That code is not right' })
    return waiting
  }

  private async find(tx: EntityManager, token: string): Promise<EmailCode> {
    const waiting = await tx.createQueryBuilder(EmailCode, 'c').addSelect('c.passwordHash').where('c.tokenHash = :hash', { hash: hashOf(token) }).setLock('pessimistic_write').getOne()
    if (!waiting || waiting.tries >= MAX_TRIES || new Date(waiting.expiresAt).getTime() < Date.now()) throw expired()
    return waiting
  }

  private deliver(to: string, code: string, joining: boolean): Promise<void> {
    return this.mail.send({
      to,
      code,
      subject: `${code} is your SiteCord code`,
      en: `Type this code in SiteCord to finish signing in. It works for 10 minutes. Never share it. ${joining ? "If you didn't ask for it, you can ignore this email." : "If you didn't ask for it, someone may know your password, so change it."}`,
      ur: `سائن اِن مکمل کرنے کے لیے یہ کوڈ SiteCord میں لکھیں۔ یہ 10 منٹ چلتا ہے۔ کسی کو نہ بتائیں۔ ${joining ? 'اگر آپ نے نہیں مانگا تو اسے چھوڑ دیں۔' : 'اگر آپ نے نہیں مانگا تو شاید کسی کو آپ کا پاس ورڈ معلوم ہے، اسے بدل لیں۔'}`,
    })
  }

  /** Kept for an hour after they end, because they count towards the limit. */
  async clearOld(): Promise<void> {
    await this.codes.delete({ createdAt: LessThan(new Date(Date.now() - 120 * MINUTE)) })
  }
}
