import { createApp } from './app.ts'
import { config } from './config.ts'
import { db } from './db/index.ts'
import { migrate } from './db/migrate.ts'
import { seedDemo } from './demo.ts'
import { startHub, stopHub } from './realtime/hub.ts'

await migrate()
if (config.demo) await seedDemo()
await startHub()

const server = createApp().listen(config.port, () => console.log(`SiteCord API on :${config.port}`))
const sweep = setInterval(() => db.q('DELETE FROM sessions WHERE expires_at < now()').catch((e) => console.error('sweep:', e.message)), 3_600_000)

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  clearInterval(sweep)
  stopHub()
  server.close(async () => {
    await db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 8000).unref()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
