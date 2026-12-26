import { can, formatMoney, plotLabel, stagesFor, type House } from '@sitecord/shared'
import { Camera, ChevronRight, MessageCircle, ReceiptText, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { timeAgo } from '../lib/format.ts'
import { useHome } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, LoadError, Progress, Skeleton, pill } from '../ui/basics.tsx'
import { Card, Title } from '../ui/page.tsx'
import { showHouse } from './Houses.tsx'
import { Setup } from './Setup.tsx'

/** The four everyday actions, less any this person's role doesn't have. */
const actionsFor = (h: House) => [
  ...(can(h.role, 'doWork') ? [{ to: 'build?new=1', label: 'Add an update', icon: Camera }] : []),
  ...(can(h.role, 'addCost') ? [{ to: 'money?new=1', label: 'Add a cost', icon: ReceiptText }] : []),
  { to: 'requests?new=1', label: 'Ask something', icon: MessageCircle },
  ...(can(h.role, 'managePeople') ? [{ to: 'people?invite=1', label: 'Invite someone', icon: UserPlus }] : []),
]

export function HouseHome() {
  const h = useCurrentHouse()
  const { data, error, refetch } = useHome(h.id)
  const [all, setAll] = useState(false)
  const owner = can(h.role, 'manageHouse')
  const finished = h.percent === 100
  useEffect(() => showScene('house', showHouse(h)), [h])
  return (
    <Column tight>
      <Title>{h.name}</Title>
      <p className="rise mt-1.5 text-ink-2 sm:mt-3">
        {[h.area, h.city, plotLabel(h.widthFt, h.depthFt)].filter(Boolean).join(', ')}
        {h.budgetPaisa && `, budget ${formatMoney(h.budgetPaisa)}`}
      </p>

      <Card className="mt-4 sm:mt-6">
        <Link to="build" className="block">
          <span className="flex items-end justify-between gap-4">
            <span className="figure text-5xl sm:text-7xl">
              {h.percent}
              <span className="text-3xl sm:text-4xl">%</span>
            </span>
            <span className="pb-1 text-right leading-snug font-bold">
              {finished ? 'Finished' : stagesFor(h.floors)[h.stageIndex]}
              {!finished && <span className="block font-medium text-ink-2">being built now</span>}
            </span>
          </span>
          <span className="mt-3 block sm:mt-5">
            <Progress value={h.percent} label="How much is built" />
          </span>
        </Link>
      </Card>

      <nav aria-label="Actions" className="rise mt-4 grid grid-cols-2 gap-3">
        {actionsFor(h).map((a) => (
          <Link key={a.to} to={a.to} className="glass flex min-h-20 flex-col justify-between gap-2 p-4 sm:min-h-24 font-extrabold transition duration-500 last:odd:col-span-2 hover:-translate-y-0.5">
            <a.icon size={24} aria-hidden className="text-accent-text" />
            {a.label}
          </Link>
        ))}
      </nav>

      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-40" />
      ) : (
        <>
          {data.waiting.length > 0 && (
            <Card title="Needs you" aside={<span className="mr-1 grid h-7 min-w-7 place-items-center rounded-full bg-accent px-2 text-sm font-extrabold text-white">{data.waiting.length}</span>} list>
              <ul>
                {data.waiting.map((w) => (
                  <li key={w.key}>
                    <Link to={w.link} className="flex min-h-14 items-center gap-3 rounded-3xl px-3 py-2 transition hover:bg-sunken">
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block font-bold">{w.title}</span>
                        <span className="block text-sm text-ink-2">{w.detail}</span>
                      </span>
                      <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {owner && <Setup house={h} />}
          {data.recent.length > 0 && (
            <Card title="What happened">
              <ol className="flex flex-col gap-3">
                {data.recent.slice(0, all ? undefined : 4).map((e) => (
                  <li key={e.id} className="leading-snug">
                    <span className="block break-words">{e.text}</span>
                    <span className="text-sm text-ink-3">{timeAgo(e.createdAt)}</span>
                  </li>
                ))}
              </ol>
              {data.recent.length > 4 && !all && (
                <Button variant="quiet" className="mt-2 -mb-2 w-full" onClick={() => setAll(true)}>
                  Show more
                </Button>
              )}
            </Card>
          )}
        </>
      )}
      {owner && (
        <Link to="details" className={pill('plain', 'mt-4 self-start')}>
          Edit house details
        </Link>
      )}
    </Column>
  )
}
