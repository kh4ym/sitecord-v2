import { db } from './db/index.ts'
import { migrate } from './db/migrate.ts'
import { seedDemo } from './demo.ts'
import { backfillTasks } from './services/tasks.ts'

await migrate()
await backfillTasks()
await seedDemo()
await db.close()
