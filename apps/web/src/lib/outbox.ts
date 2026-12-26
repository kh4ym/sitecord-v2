// Everything people post goes through here: kept on the phone first, then sent, and tried again until it arrives.
// Each entry carries its own id, so the server ignores one that arrives twice.
import type { QueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { ApiError, api, sendPhoto } from './api.ts'
import { isOnline, onNetChange } from './net.ts'
import { all, put, remove } from './store.ts'

export type Kind = 'update' | 'cost' | 'request' | 'reply'
interface Shot {
  blob: Blob
  /** Set once the server has it, so a retry doesn't send it again. */
  id?: string
  at?: number
}
export interface Entry {
  id: string
  userId: string
  houseId: string
  kind: Kind
  /** What to call it while it waits. */
  title: string
  path: string
  body: Record<string, unknown>
  photos: Shot[]
  madeAt: number
  /** Why the server refused it. Trying again won't help until the person looks. */
  problem?: string
}

let entries: Entry[] = []
let client: QueryClient | undefined
let userId: string | undefined
const listeners = new Set<() => void>()
const set = (next: Entry[]) => {
  entries = next
  listeners.forEach((fn) => fn())
}
export const useOutbox = () => useSyncExternalStore((fn) => (listeners.add(fn), () => void listeners.delete(fn)), () => entries)

/** Starts sending for whoever is signed in. Another person's unsent work waits for them. */
export async function openOutbox(id: string | undefined, c: QueryClient) {
  client = c
  userId = id
  const saved = id ? (await all<Entry>('outbox').catch(() => [])).filter((e) => e.userId === id) : []
  if (userId !== id) return
  const known = new Set(saved.map((e) => e.id))
  set([...saved, ...entries.filter((e) => e.userId === id && !known.has(e.id))].sort((a, b) => a.madeAt - b.madeAt))
  flush()
}

export async function post(entry: Omit<Entry, 'userId' | 'photos' | 'madeAt'> & { photos?: Blob[] }) {
  const full: Entry = { ...entry, userId: userId!, photos: (entry.photos ?? []).map((blob) => ({ blob })), madeAt: Date.now() }
  set([...entries, full])
  // If this phone refuses to store it, it is still sent from memory while the app stays open.
  await put('outbox', full.id, full).catch(() => {})
  flush()
}
export async function discard(id: string) {
  set(entries.filter((e) => e.id !== id))
  await remove('outbox', id).catch(() => {})
}
export function retry(id: string) {
  save(id, { problem: undefined })
  flush()
}
function save(id: string, patch: Partial<Entry>) {
  set(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  const next = entries.find((e) => e.id === id)
  return next ? put('outbox', id, next).catch(() => {}) : undefined
}

let running = false
let again: ReturnType<typeof setTimeout> | undefined
export async function flush() {
  if (running || !userId) return
  running = true
  clearTimeout(again)
  try {
    // One tab sends at a time.
    if (navigator.locks) await navigator.locks.request('sitecord-outbox', { ifAvailable: true }, (lock) => (lock ? sendAll() : undefined))
    else await sendAll()
  } finally {
    running = false
  }
  if (entries.some((e) => !e.problem)) again = setTimeout(flush, 20_000)
}

async function sendAll() {
  for (;;) {
    const next = entries.find((e) => !e.problem && e.userId === userId)
    if (!next) return
    try {
      await send(next)
    } catch (e) {
      const err = e as ApiError
      // No signal, a server restart or an ended session: keep it and try later.
      if (!(e instanceof ApiError) || err.status === 0 || err.status === 401 || err.status === 429 || err.status >= 500) return
      await save(next.id, { problem: Object.values(err.fields)[0] ?? err.message, photos: next.photos.map(({ blob }) => ({ blob })) })
      continue
    }
    await client?.invalidateQueries({ queryKey: ['house', next.houseId] })
    await discard(next.id)
  }
}

const HALF_DAY = 43_200_000
async function send(entry: Entry) {
  const photos = [...entry.photos]
  for (const [i, shot] of photos.entries()) {
    // The server drops photos that go unused for a day, so old ones are sent afresh.
    if (shot.id && Date.now() - shot.at! < HALF_DAY) continue
    photos[i] = { blob: shot.blob, id: await sendPhoto(entry.houseId, shot.blob), at: Date.now() }
    await save(entry.id, { photos: [...photos] })
  }
  await api(entry.path, { body: entry.kind === 'reply' ? entry.body : { ...entry.body, photoIds: photos.map((p) => p.id) } })
}

addEventListener('online', () => flush())
document.addEventListener('visibilitychange', () => !document.hidden && flush())
onNetChange(() => isOnline() && flush())
