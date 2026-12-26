import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { db } from './index.ts'

const dir = path.join(import.meta.dirname, 'migrations')

/** Applies each new SQL file once, in order. The lock makes two servers starting together safe. */
export async function migrate(): Promise<void> {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.tx(async (q) => {
      if (config.databaseUrl) await q('SELECT pg_advisory_xact_lock(727001)')
      if ((await q('SELECT 1 FROM schema_migrations WHERE name = $1', [name])).length) return
      // One statement per call, separated by a line holding only "--;;", so both drivers accept it.
      for (const sql of readFileSync(path.join(dir, name), 'utf8').split(/^--;;$/m)) if (sql.trim()) await q(sql)
      await q('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
      console.log(`migrated ${name}`)
    })
  }
}
