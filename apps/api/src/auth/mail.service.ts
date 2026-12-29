import { Injectable } from '@nestjs/common'
import { createTransport, type Transporter } from 'nodemailer'
import { config } from '../config.ts'
import { HttpError } from '../lib/errors.ts'

interface Letter {
  to: string
  subject: string
  /** English, then Urdu: whoever is signing in may not have chosen a language yet. */
  en: string
  ur: string
  /** Shown large: a code, or a link. */
  code?: string
  link?: { url: string; en: string; ur: string }
}

const page = ({ en, ur, code, link }: Letter) => `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#f4f2ee;font-family:system-ui,sans-serif;color:#111">
<div style="max-width:440px;margin:auto;background:#fff;border-radius:24px;padding:32px;text-align:center">
<p style="font-size:20px;font-weight:700;margin:0 0 20px">SiteCord</p>
<p style="font-size:16px;line-height:1.6;margin:0">${en}</p>
<p dir="rtl" lang="ur" style="font-size:17px;line-height:2;margin:8px 0 0">${ur}</p>
${code ? `<p style="font-size:36px;font-weight:700;letter-spacing:8px;margin:24px 0 0;color:#1a36d1">${code}</p>` : ''}
${link ? `<p style="margin:24px 0 0"><a href="${link.url}" style="display:inline-block;background:#2447f5;color:#fff;text-decoration:none;font-weight:700;border-radius:99px;padding:14px 28px">${link.en} / ${link.ur}</a></p>` : ''}
</div></body></html>`

/** Sends email through the server named in the settings. Without one, SiteCord works with passwords alone. */
@Injectable()
export class MailService {
  private readonly transport: Transporter | null = config.mail && createTransport({ host: config.mail.host, port: config.mail.port, secure: config.mail.port === 465, requireTLS: config.production && config.mail.port !== 465, auth: config.mail.user ? { user: config.mail.user, pass: config.mail.password } : undefined, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 })

  get on(): boolean {
    return this.transport !== null
  }

  async send(letter: Letter): Promise<void> {
    const { to, subject, en, ur, code, link } = letter
    try {
      await this.transport!.sendMail({ from: config.mail!.from, to, subject, text: [en, ur, code, link?.url].filter(Boolean).join('\n\n'), html: page(letter) })
    } catch (e) {
      // The address stays out of the log.
      console.error('email could not be sent:', (e as { code?: string }).code ?? 'unknown', (e as { responseCode?: number }).responseCode ?? '')
      throw new HttpError(502, 'MAIL_FAILED', 'The email could not be sent. Try again in a few minutes.')
    }
  }
}
