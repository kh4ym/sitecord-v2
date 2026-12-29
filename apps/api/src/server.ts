import { createApp } from './app.ts'
import { config } from './config.ts'
import { db } from './db/index.ts'
import { migrate } from './db/migrate.ts'
import { seedDemo } from './demo.ts'
import { StepsService } from './houses/steps.service.ts'

await migrate()
const app = await createApp()
await app.get(StepsService).backfill()
if (config.demo) await seedDemo(app)
await app.listen(config.port)
console.log(`SiteCord API on :${config.port}`)

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  setTimeout(() => process.exit(1), 8000).unref()
  await app.close()
  await db.close()
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
