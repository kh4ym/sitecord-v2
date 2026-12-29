// Alerts that arrive while the app is closed. They travel through the phone maker's own service
// (Google, Apple, Mozilla or Microsoft), encrypted so that only the person's device can read them.
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { say, type Notification } from '@sitecord/shared'
import { MoreThan, Repository } from 'typeorm'
import * as webpush from 'web-push'
import { config } from '../config.ts'
import { addOnce } from '../db/data-source.ts'
import { PushDevice } from './push-device.entity.ts'
import { AddDeviceDto } from './push.dto.ts'
import { Setting } from './setting.entity.ts'

interface Keys {
  publicKey: string
  privateKey: string
}

@Injectable()
export class PushService {
  private made: Promise<Keys> | undefined

  constructor(
    @InjectRepository(PushDevice) private readonly devices: Repository<PushDevice>,
    @InjectRepository(Setting) private readonly settings: Repository<Setting>,
  ) {}

  /** Made once, on first use, and kept in the database: changing them would silence every device. */
  keys(): Promise<Keys> {
    return (this.made ??= (async () => {
      await addOnce(this.settings.manager, Setting, { name: 'push_keys', value: { ...webpush.generateVAPIDKeys() } })
      return (await this.settings.findOneByOrFail({ name: 'push_keys' })).value as Keys
    })().catch((e) => {
      this.made = undefined
      throw e
    }))
  }

  async add(sessionHash: string, { endpoint, keys }: AddDeviceDto): Promise<void> {
    await this.devices.upsert({ endpoint, sessionHash, p256dh: keys.p256dh, auth: keys.auth }, ['endpoint'])
  }

  async remove(sessionHash: string): Promise<void> {
    await this.devices.delete({ sessionHash })
  }

  /** The last step, which leaves this machine. Tests replace it. */
  send = async (d: Pick<PushDevice, 'endpoint' | 'p256dh' | 'auth'>, payload: string): Promise<unknown> => {
    const { publicKey, privateKey } = await this.keys()
    return webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, {
      vapidDetails: { subject: config.origin?.startsWith('https:') ? config.origin : 'mailto:alerts@example.com', publicKey, privateKey },
      TTL: 86_400,
      urgency: 'high',
      timeout: 10_000,
    })
  }

  async sendTo(userId: string, n: Pick<Notification, 'id' | 'title' | 'body' | 'msg' | 'link'>): Promise<void> {
    const devices = await this.devices.find({ where: { session: { userId, expiresAt: MoreThan(new Date()) } }, relations: { session: { user: true } } })
    await Promise.all(
      devices.map(async (d) => {
        const { language } = d.session.user
        const title = n.msg ? say(language, n.msg.title) : n.title
        const body = n.msg ? n.msg.body && say(language, n.msg.body) : n.body
        try {
          await this.send(d, JSON.stringify({ id: n.id, title, body, link: n.link, lang: language }))
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode
          // The person removed the app or turned alerts off in their phone.
          if (status === 404 || status === 410) await this.devices.delete({ endpoint: d.endpoint })
          else console.error('push:', status ?? (e as Error).message)
        }
      }),
    )
  }
}
