// Live updates. A change calls pg_notify inside its own transaction, so Postgres delivers it
// to every server only after the change is saved; each server forwards it to its open apps.
import type { Response } from 'express'
import type { LiveEvent } from '@sitecord/shared'
import { db, type Query } from '../db/index.ts'
import { pushTo } from '../services/push.ts'

const CHANNEL = 'sitecord_live'
const HEARTBEAT_MS = 25_000

interface Client {
  res: Response
  sessionHash: string
}
const clients = new Map<string, Set<Client>>()

export async function publish(q: Query, userIds: string[], event: LiveEvent): Promise<void> {
  for (const userId of new Set(userIds)) await q('SELECT pg_notify($1, $2)', [CHANNEL, JSON.stringify({ userId, event })])
}

export function subscribe(userId: string, sessionHash: string, res: Response): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.write('retry: 2000\n\nevent: ready\ndata: {}\n\n')
  const client = { res, sessionHash }
  const mine = clients.get(userId) ?? new Set()
  clients.set(userId, mine.add(client))
  // More tabs than anyone uses: let the oldest go, so connections can't pile up.
  if (mine.size > 20) mine.values().next().value!.res.end()
  res.on('close', () => {
    mine.delete(client)
    if (!mine.size && clients.get(userId) === mine) clients.delete(userId)
  })
}

/** Signing out also ends that session's live connection. */
export function disconnect(sessionHash: string): void {
  for (const set of clients.values()) for (const c of set) if (c.sessionHash === sessionHash) c.res.end()
}

let heartbeat: NodeJS.Timeout | undefined

export async function startHub(): Promise<void> {
  await db.listen(CHANNEL, (payload) => {
    const { userId, event } = JSON.parse(payload) as { userId: string; event: LiveEvent }
    for (const c of clients.get(userId) ?? []) c.res.write(`data: ${JSON.stringify(event)}\n\n`)
    if (event.type === 'notification') pushTo(userId, event.notification).catch((e) => console.error('push:', e.message))
  })
  // Keeps proxies from closing quiet connections.
  heartbeat = setInterval(() => {
    for (const set of clients.values()) for (const c of set) c.res.write(': ping\n\n')
  }, HEARTBEAT_MS)
  heartbeat.unref()
}

export function stopHub(): void {
  clearInterval(heartbeat)
  for (const set of clients.values()) for (const c of set) c.res.end()
}
