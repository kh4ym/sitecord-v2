// One small API over a real PostgreSQL server (DATABASE_URL) or the embedded one (PGlite).
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import { config } from '../config.ts'

export type Row = Record<string, any>
export type Query = <T extends Row = Row>(sql: string, params?: unknown[]) => Promise<T[]>

interface Database {
  q: Query
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>
  exec(sql: string): Promise<void>
  /** Calls back for every NOTIFY on the channel, from any server instance. */
  listen(channel: string, fn: (payload: string) => void): Promise<void>
  close(): Promise<void>
}

function openServer(url: string): Database {
  const pool = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10_000, statement_timeout: 20_000 })
  pool.on('error', (err) => console.error('database pool:', err.message))
  let listener: pg.Client | null = null
  let closing = false

  const listen = async (channel: string, fn: (payload: string) => void): Promise<void> => {
    const client = new pg.Client({ connectionString: url, keepAlive: true })
    let retrying = false
    const retry = () => {
      if (closing || retrying) return
      retrying = true
      client.end().catch(() => {})
      setTimeout(() => listen(channel, fn).catch(() => {}), 2000).unref()
    }
    client.on('error', retry)
    client.on('end', retry)
    client.on('notification', (m) => fn(m.payload ?? ''))
    try {
      await client.connect()
      await client.query(`LISTEN ${channel}`)
      listener = client
    } catch (err) {
      retry()
      throw err
    }
  }

  return {
    q: async (sql, params) => (await pool.query(sql, params as any[])).rows,
    exec: async (sql) => void (await pool.query(sql)),
    async tx(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(async (sql, params) => (await client.query(sql, params as any[])).rows)
        await client.query('COMMIT')
        return result
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        throw err
      } finally {
        client.release()
      }
    },
    listen,
    async close() {
      closing = true
      await listener?.end().catch(() => {})
      await pool.end()
    },
  }
}

async function openEmbedded(dir: string): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (dir !== 'memory') mkdirSync(dir, { recursive: true })
  const lite = await PGlite.create(dir === 'memory' ? undefined : dir)
  return {
    q: async (sql, params) => (await lite.query(sql, params as any[])).rows as any[],
    exec: async (sql) => void (await lite.exec(sql)),
    tx: (fn) => lite.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any[])) as Promise<any>,
    listen: async (channel, fn) => void (await lite.listen(channel, fn)),
    close: () => lite.close(),
  }
}

export const db: Database = config.databaseUrl ? openServer(config.databaseUrl) : await openEmbedded(config.embeddedDir)
