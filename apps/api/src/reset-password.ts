// For someone locked out: gives their account a new temporary password and signs out every device.
//   docker compose exec app node apps/api/dist/src/reset-password.js person@example.com
import { randomBytes } from 'node:crypto'
import { hashPassword } from './auth/password.ts'
import { db } from './db/index.ts'

const email = process.argv[2]?.trim().toLowerCase()
if (!email) {
  console.error('usage: reset-password.js person@example.com')
  process.exit(1)
}
const password = randomBytes(9).toString('base64url')
const passwordHash = await hashPassword(password)
const found = await db.tx(async (q) => {
  const [user] = await q('UPDATE users SET password_hash = $2 WHERE email = $1 RETURNING id', [email, passwordHash])
  if (user) await q('DELETE FROM sessions WHERE user_id = $1', [user.id])
  return !!user
})
await db.close()
console.log(found ? `Temporary password: ${password}\nAsk them to change it after signing in.` : 'No account uses that email')
process.exitCode = found ? 0 : 1
