import { createApp } from './app.ts'
import { config } from './config.ts'
import { db } from './db/index.ts'
import { migrate } from './db/migrate.ts'
import { seedDemo } from './demo.ts'
import { backfillTasks } from './services/tasks.ts'
import { startHub, stopHub } from './realtime/hub.ts'

await migrate()
await backfillTasks()
if (config.demo) await seedDemo()
await startHub()

const app = await createApp()
const server = await app.listen(config.port)
console.log(`SiteCord API on :${config.port}`)
// Every hour: clear ended sessions, old invites, and photos that were uploaded but never posted.
const sweep = setInterval(async () => {
  try {
    await db.q('DELETE FROM sessions WHERE expires_at < now()')
    await db.q('DELETE FROM invites WHERE expires_at < now()')
    await db.q("DELETE FROM photos WHERE num_nonnulls(update_id, cost_id, request_id) = 0 AND created_at < now() - interval '1 day'")
  } catch (e) {
    console.error('sweep:', (e as Error).message)
  }
}, 3_600_000)

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  clearInterval(sweep)
  stopHub()
  server.close(async () => {
    await app.close()
    await db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 8000).unref()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
