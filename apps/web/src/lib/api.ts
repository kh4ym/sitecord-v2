import { t, tw } from './lang.ts'
import { setOnline } from './net.ts'

/** Something the server refused, already in the reader's language. Status 0 means it couldn't be reached. */
export class ApiError extends Error {
  readonly status: number
  readonly fields: Record<string, string>
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  // Long enough for a photo on a slow connection, short enough not to hang for ever.
  const res = await fetch(`/api${path}`, { ...init, signal: AbortSignal.timeout(init.body instanceof Blob ? 90_000 : 25_000) }).catch(() => {
    setOnline(false)
    throw new ApiError(0, t("Can't reach SiteCord. Check your connection."))
  })
  const text = await res.text().catch(() => '')
  let data: any = null
  let ours = true
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    ours = false // A proxy error page rather than our API.
  }
  setOnline(ours && res.status < 500)
  if (!res.ok || !ours) {
    const fields = Object.fromEntries(Object.entries((data?.fields ?? {}) as Record<string, string>).map(([k, v]) => [k, tw(v)]))
    throw new ApiError(ours ? res.status : 502, data?.message ? tw(data.message) : t('SiteCord is not responding. Try again shortly.'), fields)
  }
  return data as T
}

/** Sends one photo, already shrunk by lib/photos. */
export const sendPhoto = async (houseId: string, blob: Blob) =>
  (await request<{ id: string }>(`/houses/${houseId}/photos`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })).id

export function api<T>(path: string, { method, body }: { method?: string; body?: unknown } = {}): Promise<T> {
  if (body === undefined) return request(path, { method: method ?? 'GET' })
  return request(path, { method: method ?? 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}
