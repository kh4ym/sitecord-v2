import { createApp } from './app.ts'
import { db } from './db/index.ts'
import { migrate } from './db/migrate.ts'
import { seedDemo } from './demo.ts'
import { StepsService } from './houses/steps.service.ts'

await migrate()
const app = await createApp()
await app.get(StepsService).backfill()
await seedDemo(app)
await app.close()
await db.close()
