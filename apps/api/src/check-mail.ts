// Sends a test email with the settings in place, to try before anyone depends on it for signing in.
//   docker compose exec app node apps/api/dist/src/check-mail.js you@example.com
import { config } from './config.ts'
import { MailService } from './auth/mail.service.ts'

const to = process.argv[2]
if (!to || !config.mail) {
  console.error(to ? 'Email is not set up: SMTP_HOST is empty' : 'usage: check-mail.js you@example.com')
  process.exit(1)
}
try {
  await new MailService().send({ to, subject: 'SiteCord can send email', en: 'This is a test. Sign-in codes and password links will arrive like this.', ur: 'یہ آزمائشی پیغام ہے۔ سائن اِن کے کوڈ اور پاس ورڈ کے لنک اسی طرح آئیں گے۔' })
  console.log('Sent. Check the inbox, and the spam folder.')
} catch {
  process.exitCode = 1
}
