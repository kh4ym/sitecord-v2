import { ROLE_LABELS, percentBuilt, stagesFor } from '@sitecord/shared'
import { Check } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useCurrentHouse } from '../Shell.tsx'
import { House3D } from '../three/House3D.tsx'
import { Avatar, Message, Progress, cn } from '../ui/basics.tsx'

const Title = ({ children }: { children: string }) => <h1 className="mt-2 mb-6 text-3xl font-extrabold tracking-tight">{children}</h1>

export function HouseHome() {
  const h = useCurrentHouse()
  const built = percentBuilt(h.floors, h.stageIndex, h.stageProgress)
  const stages = stagesFor(h.floors)
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start">
      <section className="relative h-[46dvh] min-h-72 overflow-hidden rounded-3xl bg-accent-soft sm:h-[56dvh] xl:h-[calc(100dvh-9rem)]">
        <House3D widthFt={h.widthFt} depthFt={h.depthFt} floors={h.floors} position={h.stageIndex + h.stageProgress / 100} label={`${h.name}, ${built}% built. ${stages[h.stageIndex]} is under way.`} />
        <p className="pointer-events-none absolute bottom-4 left-5 text-sm font-semibold text-ink-2">Drag to turn</p>
      </section>
      <div className="flex flex-col gap-6">
        <div className="rise">
          <h1 className="text-3xl font-extrabold tracking-tight">{h.name}</h1>
          <p className="mt-1 text-ink-2">
            {[h.area, h.city].filter(Boolean).join(', ')}, {h.widthFt} × {h.depthFt} ft
          </p>
          <div className="mt-5 mb-2 flex items-baseline justify-between gap-3">
            <span className="font-bold">{stages[h.stageIndex]} under way</span>
            <span className="text-2xl font-extrabold tabular-nums">{built}%</span>
          </div>
          <Progress value={built} label="Overall progress" />
        </div>
        <ol className="flex flex-col" aria-label="Stages">
          {stages.map((name, i) => {
            const done = i < h.stageIndex || (i === h.stageIndex && h.stageProgress === 100)
            const now = i === h.stageIndex && !done
            return (
              <li key={name} className="rise flex min-h-12 items-center gap-3 border-b border-line last:border-0" style={{ '--i': i + 1 } as CSSProperties}>
                <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-full', done ? 'bg-ink text-white' : now ? 'bg-accent' : 'ring-2 ring-line')}>
                  {done && <Check size={14} strokeWidth={3} />}
                </span>
                <span className={cn('flex-1', now ? 'font-extrabold' : done ? 'font-semibold' : 'text-ink-3')}>{name}</span>
                <span className="text-sm text-ink-3">{done ? 'Done' : now ? `${h.stageProgress}%` : 'To come'}</span>
              </li>
            )
          })}
        </ol>
        <Link to="people" className="flex min-h-14 items-center gap-3 rounded-2xl bg-white p-3 font-bold ring-1 ring-line transition hover:ring-field">
          <span className="flex -space-x-2">
            {h.members.slice(0, 4).map((m) => (
              <Avatar key={m.id} name={m.name} className="ring-2 ring-white" />
            ))}
          </span>
          {h.members.length === 1 ? 'Just you so far' : `${h.members.length} people`}
        </Link>
      </div>
    </div>
  )
}

export function People() {
  const { members } = useCurrentHouse()
  return (
    <>
      <Title>People</Title>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {members.map((m, i) => (
          <li key={m.id} className="rise flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-line" style={{ '--i': i } as CSSProperties}>
            <Avatar name={m.name} />
            <div className="min-w-0">
              <p className="truncate font-bold">{m.name}</p>
              <p className="text-sm text-ink-3">{ROLE_LABELS[m.role]}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Upcoming({ title, children }: { title: string; children: string }) {
  return (
    <>
      <Title>{title}</Title>
      <Message title="Not built yet">{children}</Message>
    </>
  )
}
