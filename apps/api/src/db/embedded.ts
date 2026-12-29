// The embedded database (PGlite) behind the same few calls as pg.Pool, so TypeORM and plain SQL both
// work with it. It has one connection, so whoever is using it finishes before the next begins.
import { EventEmitter } from 'node:events'
import { mkdirSync } from 'node:fs'
import type { PGlite } from '@electric-sql/pglite'

type Release = () => void
type OnConnect = (err: Error | undefined, client: LiteClient, release: Release) => void

/** PostgreSQL's name for what a statement did, which TypeORM reads to count changed rows. */
const commandOf = (sql: string) => /^\s*(?:--.*\n\s*)*(\w+)/.exec(sql)?.[1]?.toUpperCase() ?? ''

class LiteClient extends EventEmitter {
  private readonly lite: PGlite
  readonly release: Release
  constructor(lite: PGlite, release: Release) {
    super()
    this.lite = lite
    this.release = release
  }
  async query(sql: string, params?: unknown[]) {
    const { rows, affectedRows } = await this.lite.query<Record<string, any>>(sql, params as any[])
    return { rows, rowCount: affectedRows ?? rows.length, command: commandOf(sql) }
  }
}

export class LitePool extends EventEmitter {
  private last: Promise<void> = Promise.resolve()
  readonly lite: PGlite
  constructor(lite: PGlite) {
    super()
    this.lite = lite
  }

  static async open(dir: string): Promise<LitePool> {
    const { PGlite } = await import('@electric-sql/pglite')
    if (dir !== 'memory') mkdirSync(dir, { recursive: true })
    return new LitePool(await PGlite.create(dir === 'memory' ? undefined : dir))
  }

  private async take(): Promise<LiteClient> {
    const before = this.last
    let done!: Release
    this.last = new Promise((ok) => (done = ok))
    await before
    return new LiteClient(this.lite, done)
  }
  connect(): Promise<LiteClient>
  connect(fn: OnConnect): void
  connect(fn?: OnConnect) {
    const client = this.take()
    if (!fn) return client
    void client.then((c) => fn(undefined, c, c.release))
  }

  async query(sql: string, params?: unknown[]) {
    const client = await this.take()
    try {
      return await client.query(sql, params)
    } finally {
      client.release()
    }
  }

  async end(fn?: (err?: Error) => void): Promise<void> {
    await this.last
    if (!this.lite.closed) await this.lite.close()
    fn?.()
  }
}
