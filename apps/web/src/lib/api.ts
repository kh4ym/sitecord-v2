export class ApiError extends Error {
  readonly status: number
  readonly fields: Record<string, string>
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

/** Sends one photo, already shrunk by lib/photos. */
export async function sendPhoto(houseId: string, blob: Blob): Promise<string> {
  const res = await fetch(`/api/houses/${houseId}/photos`, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!res?.ok) throw new ApiError(res?.status ?? 0, data?.message ?? 'The photo did not upload')
  return data.id
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }).catch(() => {
    throw new ApiError(0, "Can't reach SiteCord. Check your connection.")
  })
  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // A proxy error page rather than our API.
  }
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'SiteCord is not responding. Try again shortly.', data?.fields)
  return data as T
}
