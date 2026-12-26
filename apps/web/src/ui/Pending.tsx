import { CloudOff, LoaderCircle, TriangleAlert } from 'lucide-react'
import { t } from '../lib/lang.ts'
import { useOnline } from '../lib/net.ts'
import { discard, retry, useOutbox, type Kind } from '../lib/outbox.ts'
import { Button } from './basics.tsx'

/** Work from this phone that hasn't reached SiteCord yet. */
export function Pending({ houseId, kinds }: { houseId: string; kinds?: Kind[] }) {
  const online = useOnline()
  const mine = useOutbox().filter((e) => e.houseId === houseId && (!kinds || kinds.includes(e.kind)))
  if (!mine.length) return null
  return (
    <ul aria-live="polite" className="glass rise mt-4 flex flex-col gap-3 p-5 sm:p-6">
      {mine.map((e) => (
        <li key={e.id}>
          <div className="flex items-start gap-3">
            {e.problem ? <TriangleAlert size={20} aria-hidden className="mt-0.5 shrink-0 text-danger" /> : online ? <LoaderCircle size={20} aria-hidden className="mt-0.5 shrink-0 animate-spin text-accent-text" /> : <CloudOff size={20} aria-hidden className="mt-0.5 shrink-0 text-ink-2" />}
            <p className="min-w-0 flex-1 leading-snug">
              <span className="line-clamp-2 font-bold break-words" dir="auto">
                {e.title}
              </span>
              <span className={e.problem ? 'text-sm font-bold text-danger' : 'text-sm text-ink-2'}>{e.problem ?? (online ? t('Sending') : t('Saved on this phone. It sends by itself when you have a signal.'))}</span>
            </p>
          </div>
          {e.problem && (
            <div className="mt-2 flex gap-2">
              <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => discard(e.id)}>
                {t('Delete it')}
              </Button>
              <Button className="min-h-11 flex-1 px-3!" onClick={() => retry(e.id)}>
                {t('Try again')}
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

export function OfflineNote() {
  const online = useOnline()
  return (
    <div role="status" className="pointer-events-none fixed top-[calc(4.75rem+env(safe-area-inset-top))] left-1/2 z-20 -translate-x-1/2">
      {!online && (
        <p className="rise flex items-center gap-2 rounded-full bg-solid px-4 py-1.5 text-sm font-bold whitespace-nowrap text-on-solid">
          <CloudOff size={16} aria-hidden /> {t('No signal. You can keep working.')}
        </p>
      )}
    </div>
  )
}
