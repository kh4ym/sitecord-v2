// One small API over a real PostgreSQL server (DATABASE_URL) or the embedded one (PGlite).
// TypeORM uses the same connections (see data-source.ts), so both can be used side by side.
import pg from 'pg'
import { config } from '../config.ts'
import { LitePool } from './embedded.ts'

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

function openPool(url: string): pg.Pool {
  const made = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10_000, statement_timeout: 20_000 })
  made.on('error', (err) => console.error('database pool:', err.message))
  return made
}
/** Every connection to the database comes from here. */
export const pool: pg.Pool | LitePool = config.databaseUrl ? openPool(config.databaseUrl) : await LitePool.open(config.embeddedDir)

/** Listening needs a connection of its own, opened again whenever it drops. */
function serverListener(url: string) {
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
  const stop = async () => {
    closing = true
    await listener?.end().catch(() => {})
  }
  return { listen, stop }
}
const server = config.databaseUrl ? serverListener(config.databaseUrl) : null

let closed: Promise<void> | undefined
export const db: Database = {
  q: async (sql, params) => (await pool.query(sql, params as any[])).rows as any[],
  exec: async (sql) => void (await (pool instanceof LitePool ? pool.lite.exec(sql) : pool.query(sql))),
  async tx(fn) {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const result = await fn(async (sql, params) => (await client.query(sql, params as any[])).rows as any[])
      await client.query('COMMIT')
      return result
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      throw err
    } finally {
      client.release()
    }
  },
  listen: async (channel, fn) => (pool instanceof LitePool ? void (await pool.lite.listen(channel, fn)) : server!.listen(channel, fn)),
  close: () => (closed ??= (async () => {
    await server?.stop()
    // TypeORM may have closed it already.
    if (pool instanceof LitePool || !pool.ending) await pool.end()
  })()),
}
