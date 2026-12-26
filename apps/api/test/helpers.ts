import type { AddressInfo } from 'node:net'
import type { LiveEvent } from '@sitecord/shared'

process.env.PGLITE_DIR ??= 'memory'
process.env.DEMO_MODE = 'true'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])

export async function boot() {
  const { createApp } = await import('../src/app.ts')
  const { db } = await import('../src/db/index.ts')
  const { migrate } = await import('../src/db/migrate.ts')
  const { seedDemo } = await import('../src/demo.ts')
  const { startHub, stopHub } = await import('../src/realtime/hub.ts')
  await migrate()
  await seedDemo()
  await startHub()
  const server = createApp().listen(0)
  await new Promise((ok) => server.once('listening', ok))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`

  /** One browser: keeps its own cookie. */
  function browser() {
    let cookie = ''
    const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
      const res = await fetch(base + path, {
        method,
        headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      })
      const set = res.headers.getSetCookie()[0]
      if (set) cookie = set.split(';')[0]!
      const text = await res.text()
      return { status: res.status, body: text ? JSON.parse(text) : null }
    }
    const photo = async (houseId: string, bytes: Uint8Array<ArrayBuffer> = PNG) => {
      const res = await fetch(`${base}/houses/${houseId}/photos`, { method: 'POST', headers: { cookie, 'content-type': 'image/png' }, body: bytes })
      return { status: res.status, body: await res.json() }
    }
    const status = async (path: string) => {
      const res = await fetch(base + path, { headers: { cookie } })
      await res.arrayBuffer()
      return res.status
    }
    /** Opens the live stream; next() resolves with the following event. */
    const live = async () => {
      const abort = new AbortController()
      const res = await fetch(`${base}/stream`, { headers: { cookie }, signal: abort.signal })
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      const chunk = async (): Promise<string | null> => {
        for (;;) {
          const end = buffer.indexOf('\n\n')
          if (end >= 0) {
            const out = buffer.slice(0, end)
            buffer = buffer.slice(end + 2)
            return out
          }
          const { value, done } = await reader.read()
          if (done) return null
          buffer += value
        }
      }
      while (!(await chunk())?.includes('event: ready'));
      const next = async (): Promise<LiveEvent | null> => {
        for (;;) {
          const c = await chunk()
          if (c === null) return null
          if (c.startsWith('data: ')) return JSON.parse(c.slice(6))
        }
      }
      return { next, close: () => abort.abort() }
    }
    return { send, photo, status, live }
  }

  const stop = async () => {
    stopHub()
    server.closeAllConnections()
    await new Promise((ok) => server.close(ok))
    await db.close()
  }
  return { browser, db, stop }
}
