import type { Msg, Params, Text } from '@sitecord/shared'

// A live message has to fit in PostgreSQL's 8 kB NOTIFY limit, so long parts are cut.
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)
export function trim(text: Msg): Msg
export function trim(text: Text): Text
export function trim(text: Text): Text {
  if (typeof text === 'string') return cut(text, 400)
  const p: Params = {}
  for (const [k, v] of Object.entries(text.p ?? {})) p[k] = Array.isArray(v) ? v.slice(0, 8).map((x) => cut(x, 80)) : typeof v === 'string' ? cut(v, 200) : v
  return { ...text, p }
}
