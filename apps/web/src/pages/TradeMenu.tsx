import { WORKS, WORK_LABELS, hiredFor, isSpecialist, type House, type Skill, type Task } from '@sitecord/shared'
import { useState } from 'react'
import { Link } from 'react-router'
import { list, t, tw } from '../lib/lang.ts'
import { useMe } from '../lib/queries.ts'
import { TRADE_ICONS, pageOf } from '../lib/trades.ts'
import { Button } from '../ui/basics.tsx'
import { Card } from '../ui/page.tsx'

/** Who looks after one kind of work: the person hired for just that, else the overall contractor, else the owner. */
export function useKeeper(h: House) {
  const { data: me } = useMe()
  return (work: Skill): string | null => {
    const hired = h.members.filter((m) => hiredFor(m).includes(work))
    const special = hired.filter(isSpecialist)
    const keepers = special.length ? special : hired.length ? hired : h.selfRun || h.forClient ? h.members.filter((m) => m.role === 'OWNER') : []
    return keepers.length ? list(keepers.map((m) => (m.id === me?.id ? t('You') : m.name))) : null
  }
}

/** Every kind of work as its own door, with who does it and how far it has got. */
export function TradeMenu({ house: h, tasks }: { house: House; tasks: Task[] }) {
  const keeper = useKeeper(h)
  const [all, setAll] = useState(false)
  const stepsOf = (w: Skill) => tasks.filter((x) => x.trade === w)
  const inUse = WORKS.filter((w) => stepsOf(w).length > 0)
  const rest = WORKS.length - inUse.length
  return (
    <Card title={t('Who does what')}>
      <ul className="grid grid-cols-2 gap-2 sm:gap-3">
        {(all ? WORKS : inUse).map((w) => {
          const steps = stepsOf(w)
          const done = steps.filter((x) => x.done).length
          const Icon = TRADE_ICONS[w]
          return (
            <li key={w}>
              <Link to={`/h/${h.id}/build/${pageOf(w)}`} className="flex h-full min-h-28 flex-col justify-between gap-2 rounded-3xl bg-surface p-4 leading-snug ring-1 ring-line transition hover:ring-field">
                <span className="flex items-start justify-between gap-2">
                  <Icon size={22} aria-hidden className="text-accent-text" />
                  <span className="text-sm text-ink-2">{!steps.length ? t('No steps yet') : done === steps.length ? t('Done') : t('{n} of {total}', { n: done, total: steps.length })}</span>
                </span>
                <span className="min-w-0">
                  <span className="block font-extrabold">{tw(WORK_LABELS[w])}</span>
                  <span className="block truncate text-sm text-ink-2">{keeper(w) ?? t('Nobody yet')}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      {rest > 0 && !all && (
        <Button variant="quiet" className="mt-2 -mb-2 w-full" onClick={() => setAll(true)}>
          {t('Show other work')}
        </Button>
      )}
    </Card>
  )
}
