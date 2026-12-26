const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' })

export function timeAgo(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  if (s > -60) return 'just now'
  if (s > -3600) return relative.format(Math.round(s / 60), 'minute')
  if (s > -86_400) return relative.format(Math.round(s / 3600), 'hour')
  if (s > -604_800) return relative.format(Math.round(s / 86_400), 'day')
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
