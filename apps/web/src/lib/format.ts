import { getLang, t } from './lang.ts'

const locale = () => (getLang() === 'ur' ? 'ur-PK' : 'en-GB')

export function timeAgo(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  const relative = new Intl.RelativeTimeFormat(getLang(), { numeric: 'auto', style: 'short' })
  if (s > -60) return t('just now')
  if (s > -3600) return relative.format(Math.round(s / 60), 'minute')
  if (s > -86_400) return relative.format(Math.round(s / 3600), 'hour')
  if (s > -604_800) return relative.format(Math.round(s / 86_400), 'day')
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })
}

export const dayOf = (iso: string) => new Date(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
export const momentOf = (iso: string) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
