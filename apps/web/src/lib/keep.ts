// Keeps a copy of what was last seen on this device, so the app opens and reads without a signal.
import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query'
import type { User } from '@sitecord/shared'
import { get, put, remove } from './store.ts'

const NAME = 'pages'
const KEEP_DAYS = 14
const KINDS = ['me', 'house', 'houses', 'joins', 'notifications']
interface Kept {
  at: number
  state: ReturnType<typeof dehydrate>
}

export async function restore(client: QueryClient) {
  // A stuck store must never stop the app from opening.
  const kept = await Promise.race([get<Kept>('kept', NAME), new Promise<undefined>((ok) => setTimeout(ok, 800, undefined))]).catch(() => undefined)
  if (kept && Date.now() - kept.at < KEEP_DAYS * 86_400_000) {
    hydrate(client, kept.state)
    // Shown at once, then checked with the server.
    client.invalidateQueries()
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  let owner = client.getQueryData<User | null>(['me'])?.id
  client.getQueryCache().subscribe((e) => {
    if (e.type !== 'updated' && e.type !== 'removed') return
    if (e.query.queryKey[0] === 'me') {
      const me = client.getQueryData<User | null>(['me'])
      // Signed out, or someone else now: nothing of the last person stays behind.
      if (me !== undefined && me?.id !== owner) {
        if (owner) {
          client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'demo' })
          remove('kept', NAME).catch(() => {})
        }
        owner = me?.id
      }
    }
    timer ??= setTimeout(() => {
      timer = undefined
      if (!client.getQueryData(['me'])) return
      const state = dehydrate(client, { shouldDehydrateQuery: (q) => q.state.data !== undefined && KINDS.includes(String(q.queryKey[0])), shouldDehydrateMutation: () => false })
      put('kept', NAME, { at: Date.now(), state } satisfies Kept).catch(() => {})
    }, 1000)
  })
}
