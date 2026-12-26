import { ROLE_LABELS, percentBuilt, stagesFor, type HouseSummary } from '@sitecord/shared'
import type { CSSProperties, PointerEvent } from 'react'
import { Link } from 'react-router'
import { useHouses, useMe } from '../lib/queries.ts'
import { Account, TopBar } from '../Shell.tsx'
import { House3D } from '../three/House3D.tsx'
import { LoadError, Message, Progress, Skeleton, Wordmark } from '../ui/basics.tsx'

export function Houses() {
  const { data: me } = useMe()
  const { data, error, refetch } = useHouses()
  return (
    <div className="mx-auto max-w-6xl">
      <TopBar>
        <Wordmark />
      </TopBar>
      <main className="px-4 pb-12 sm:px-6">
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Hello, {me?.name.split(' ')[0]}</h1>
        <div className="mt-6">
          {error && !data ? (
            <LoadError error={error} retry={refetch} />
          ) : !data ? (
            <div className="grid gap-5 md:grid-cols-2">
              <Skeleton className="h-96" />
              <Skeleton className="h-96" />
            </div>
          ) : data.length === 0 ? (
            <Message title="No houses yet">Houses you own or are invited to will appear here. Creating one arrives in the next update.</Message>
          ) : (
            <ul className="grid gap-5 md:grid-cols-2">
              {data.map((h, i) => (
                <li key={h.id} className="rise" style={{ '--i': i } as CSSProperties}>
                  <Card house={h} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-10 max-w-sm border-t border-line pt-6">
          <Account />
        </div>
      </main>
    </div>
  )
}

/** Leans a card gently towards a mouse. Touch screens are left alone. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width - 0.5
  const y = (e.clientY - r.top) / r.height - 0.5
  el.style.transform = `perspective(1000px) rotateX(${-y * 4}deg) rotateY(${x * 5}deg)`
}

function Card({ house: h }: { house: HouseSummary }) {
  const built = percentBuilt(h.floors, h.stageIndex, h.stageProgress)
  return (
    <Link
      to={`/h/${h.id}`}
      onPointerMove={tilt}
      onPointerLeave={(e) => (e.currentTarget.style.transform = '')}
      className="block overflow-hidden rounded-3xl bg-white ring-1 ring-line transition duration-300 ease-out hover:shadow-lift"
    >
      <div className="pointer-events-none h-56 bg-accent-soft sm:h-64">
        <House3D widthFt={h.widthFt} depthFt={h.depthFt} floors={h.floors} position={h.stageIndex + h.stageProgress / 100} label={`${h.name}, ${built}% built`} />
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-extrabold">{h.name}</h2>
            <p className="truncate text-ink-3">{[h.area, h.city].filter(Boolean).join(', ')}</p>
          </div>
          <span className="shrink-0 rounded-lg bg-sunken px-2.5 py-1 text-sm font-bold">{ROLE_LABELS[h.role]}</span>
        </div>
        <div className="mt-4 mb-2 flex justify-between gap-3 font-bold">
          <span>{stagesFor(h.floors)[h.stageIndex]}</span>
          <span className="tabular-nums">{built}% built</span>
        </div>
        <Progress value={built} label={`${h.name} progress`} />
      </div>
    </Link>
  )
}
