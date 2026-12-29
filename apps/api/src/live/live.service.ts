// Live updates. A change calls pg_notify inside its own transaction, so PostgreSQL delivers it
// to every server only after the change is saved; each server forwards it to its open apps.
import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common'
import type { LiveEvent } from '@sitecord/shared'
import type { Response } from 'express'
import type { EntityManager } from 'typeorm'
import { db } from '../db/index.ts'
import { PushService } from './push.service.ts'

const CHANNEL = 'sitecord_live'
const HEARTBEAT_MS = 25_000

interface Client {
  res: Response
  sessionHash: string
}

@Injectable()
export class LiveService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly clients = new Map<string, Set<Client>>()
  private heartbeat: NodeJS.Timeout | undefined

  constructor(private readonly push: PushService) {}

  async onApplicationBootstrap() {
    await db.listen(CHANNEL, (payload) => {
      const { userId, event } = JSON.parse(payload) as { userId: string; event: LiveEvent }
      for (const c of this.clients.get(userId) ?? []) c.res.write(`data: ${JSON.stringify(event)}\n\n`)
      if (event.type === 'notification') this.push.sendTo(userId, event.notification).catch((e) => console.error('push:', e.message))
    })
    // Keeps proxies from closing quiet connections.
    this.heartbeat = setInterval(() => this.everyone((c) => c.res.write(': ping\n\n')), HEARTBEAT_MS)
    this.heartbeat.unref()
  }

  onModuleDestroy() {
    clearInterval(this.heartbeat)
    this.everyone((c) => c.res.end())
  }

  private everyone(fn: (c: Client) => void): void {
    for (const set of this.clients.values()) for (const c of set) fn(c)
  }

  async publish(tx: EntityManager, userIds: string[], event: LiveEvent): Promise<void> {
    for (const userId of new Set(userIds)) await tx.query('SELECT pg_notify($1, $2)', [CHANNEL, JSON.stringify({ userId, event })])
  }

  subscribe(userId: string, sessionHash: string, res: Response): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.write('retry: 2000\n\nevent: ready\ndata: {}\n\n')
    const client = { res, sessionHash }
    const mine = this.clients.get(userId) ?? new Set()
    this.clients.set(userId, mine.add(client))
    // More tabs than anyone uses: let the oldest go, so connections can't pile up.
    if (mine.size > 20) mine.values().next().value!.res.end()
    res.on('close', () => {
      mine.delete(client)
      if (!mine.size && this.clients.get(userId) === mine) this.clients.delete(userId)
    })
  }

  /** Signing out also ends that session's live connection. */
  disconnect(sessionHash: string): void {
    this.everyone((c) => {
      if (c.sessionHash === sessionHash) c.res.end()
    })
  }
}
