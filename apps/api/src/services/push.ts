// Alerts that arrive while the app is closed. They travel through the phone maker's own service
// (Google, Apple, Mozilla or Microsoft), encrypted so that only the person's device can read them.
import { say, type Lang, type Notification } from '@sitecord/shared'
import * as webpush from 'web-push'
import { config } from '../config.ts'
import { db } from '../db/index.ts'

interface Keys {
  publicKey: string
  privateKey: string
}
let keys: Promise<Keys> | undefined

/** Made once, on first use, and kept in the database: changing them would silence every device. */
export const pushKeys = () =>
  (keys ??= (async () => {
    await db.q("INSERT INTO settings (name, value) VALUES ('push_keys', $1::jsonb) ON CONFLICT (name) DO NOTHING", [JSON.stringify(webpush.generateVAPIDKeys())])
    const [row] = await db.q<{ value: Keys }>("SELECT value FROM settings WHERE name = 'push_keys'")
    return row!.value
  })().catch((e) => {
    keys = undefined
    throw e
  }))

/** Only real push services, so nobody can point our server at an address of their choosing. */
export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false
  const { protocol, hostname, port } = new URL(endpoint)
  return protocol === 'https:' && !port && /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(hostname)
}

export interface Device {
  endpoint: string
  p256dh: string
  auth: string
}
type Send = (device: Device, payload: string) => Promise<unknown>
const overTheWire: Send = async (d, payload) => {
  const { publicKey, privateKey } = await pushKeys()
  return webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, {
    vapidDetails: { subject: config.origin?.startsWith('https:') ? config.origin : 'mailto:alerts@example.com', publicKey, privateKey },
    TTL: 86_400,
    urgency: 'high',
    timeout: 10_000,
  })
}
let send = overTheWire
/** Tests replace the last step, which would leave the machine. */
export const replaceSender = (fn: Send) => void (send = fn)

export async function pushTo(userId: string, n: Pick<Notification, 'id' | 'title' | 'body' | 'msg' | 'link'>): Promise<void> {
  const devices = await db.q<Device & { language: Lang }>(
    `SELECT d.endpoint, d.p256dh, d.auth, u.language FROM push_devices d JOIN sessions s ON s.token_hash = d.session_hash AND s.expires_at > now()
     JOIN users u ON u.id = s.user_id WHERE s.user_id = $1`,
    [userId],
  )
  await Promise.all(
    devices.map(async (d) => {
      const title = n.msg ? say(d.language, n.msg.title) : n.title
      const body = n.msg ? n.msg.body && say(d.language, n.msg.body) : n.body
      try {
        await send(d, JSON.stringify({ id: n.id, title, body, link: n.link, lang: d.language }))
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // The person removed the app or turned alerts off in their phone.
        if (status === 404 || status === 410) await db.q('DELETE FROM push_devices WHERE endpoint = $1', [d.endpoint])
        else console.error('push:', status ?? (e as Error).message)
      }
    }),
  )
}
