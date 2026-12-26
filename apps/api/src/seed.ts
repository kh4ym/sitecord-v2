import { db } from './db/index.ts'
import { migrate } from './db/migrate.ts'
import { seedDemo } from './demo.ts'

await migrate()
await seedDemo()
await db.close()
