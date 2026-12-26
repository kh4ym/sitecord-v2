import { ROLE_LABELS, can, formatMoney, percentBuilt, plotLabel, stagesFor } from '@sitecord/shared'
import { Check } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { timeAgo } from '../lib/format.ts'
import { useNotifications } from '../lib/queries.ts'
import { HAT, showScene } from '../stage/store.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { Link } from 'react-router'
import { Setup } from './Setup.tsx'
import { Avatar, Progress, cn, pill } from '../ui/basics.tsx'
import { showHouse } from './Houses.tsx'

const Title = ({ children }: { children: ReactNode }) => <h1 className="display rise text-5xl xl:text-6xl">{children}</h1>
const Later = ({ children }: { children: string }) => (
  <div className="glass rise mt-7 p-6" style={{ '--i': 1 } as CSSProperties}>
    <p className="font-extrabold">Not built yet</p>
    <p className="mt-1 text-ink-2">{children}</p>
  </div>
)

export function HouseHome() {
  const h = useCurrentHouse()
  const built = percentBuilt(h.floors, h.stageIndex, h.stageProgress)
  const stages = stagesFor(h.floors)
  useEffect(() => showScene('house', showHouse(h)), [h])
  return (
    <Column>
      <Title>{h.name}</Title>
      <p className="rise mt-3 text-ink-2">
        {[h.area, h.city, plotLabel(h.widthFt, h.depthFt)].filter(Boolean).join(', ')}
        {h.budgetPaisa && `, budget ${formatMoney(h.budgetPaisa)}`}
      </p>
      {can(h.role, 'manageHouse', h) && <Setup house={h} />}
      <section aria-label="Progress" className="glass rise mt-4 p-6" style={{ '--i': 2 } as CSSProperties}>
        <div className="flex items-end justify-between gap-4">
          <p className="figure text-7xl">
            {built}
            <span className="text-4xl">%</span>
          </p>
          <p className="pb-1 text-right leading-snug font-bold">
            {stages[h.stageIndex]}
            <span className="block font-medium text-ink-2">under way</span>
          </p>
        </div>
        <div className="mt-5">
          <Progress value={built} label="Overall progress" />
        </div>
        <ol className="mt-4" aria-label="Stages">
          {stages.map((name, i) => {
            const done = i < h.stageIndex || (i === h.stageIndex && h.stageProgress === 100)
            const now = i === h.stageIndex && !done
            return (
              <li key={name} className="flex min-h-10 items-center gap-3">
                <span aria-hidden className={cn('grid size-5 shrink-0 place-items-center rounded-full', done ? 'bg-solid text-on-solid' : now ? 'bg-accent' : 'ring-1 ring-field')}>
                  {done && <Check size={12} strokeWidth={3.5} />}
                </span>
                <span className={cn('flex-1', now ? 'font-extrabold' : 'text-ink-2')}>{name}</span>
                <span className="text-sm text-ink-2">{done ? 'Done' : now ? `${h.stageProgress}%` : 'To come'}</span>
              </li>
            )
          })}
        </ol>
      </section>
      {can(h.role, 'manageHouse', h) && (
        <Link to="details" className={pill('plain', 'mt-4 self-start')}>
          Edit house details
        </Link>
      )}
    </Column>
  )
}

export function Build() {
  const h = useCurrentHouse()
  useEffect(() => showScene('open', { ...showHouse(h), lifted: true }), [h])
  return (
    <Column>
      <Title>Build</Title>
      <Later>Stages, daily reports, photos and inspections will share one timeline here.</Later>
    </Column>
  )
}

export function Money() {
  useEffect(() => showScene('money'), [])
  return (
    <Column>
      <Title>Money</Title>
      <Later>Budget, purchases, payments and materials will live here.</Later>
    </Column>
  )
}

export function Requests() {
  const { data } = useNotifications()
  const items = data?.items ?? []
  // The phone in the scene shows this person's real notifications, as they arrive.
  useEffect(() => showScene('alerts', data ? { notes: data.items.slice(0, 4).map(({ title, body }) => ({ title, body })) } : {}), [data])
  return (
    <Column>
      <Title>Requests</Title>
      <Later>Every question, change, approval and inspection request will arrive in this one inbox.</Later>
      {items.length > 0 && (
        <section className="glass rise mt-4 p-6" style={{ '--i': 2 } as CSSProperties}>
          <h2 className="font-extrabold">Latest alerts</h2>
          <ul className="mt-2 divide-y divide-line">
            {items.slice(0, 3).map((n) => (
              <li key={n.id} className="py-3">
                <p className="font-bold">{n.title}</p>
                <p className="flex justify-between gap-3 text-sm text-ink-2">
                  <span>{n.body}</span>
                  <span className="shrink-0">{timeAgo(n.createdAt)}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Column>
  )
}

export function People() {
  const { members } = useCurrentHouse()
  const [picked, setPicked] = useState<number | null>(null)
  useEffect(() => showScene('people', { hats: members.slice(0, 5).map((m) => HAT[m.role]), picked }), [members, picked])
  useEffect(() => () => showScene('people', { picked: null }), [])
  return (
    <Column>
      <Title>People</Title>
      <ul className="glass rise mt-7 p-3" style={{ '--i': 1 } as CSSProperties} onPointerLeave={() => setPicked(null)}>
        {members.map((m, i) => (
          <li key={m.id} onPointerEnter={() => setPicked(i < 5 ? i : null)} className="flex items-center gap-4 rounded-3xl p-3 transition duration-500 hover:bg-sunken">
            <Avatar name={m.name} />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block truncate font-bold">{m.name}</span>
              <span className="block text-ink-2">{ROLE_LABELS[m.role]}</span>
            </span>
            <span aria-hidden className="size-3.5 rounded-full ring-1 ring-field" style={{ background: HAT[m.role] }} />
          </li>
        ))}
      </ul>
    </Column>
  )
}
