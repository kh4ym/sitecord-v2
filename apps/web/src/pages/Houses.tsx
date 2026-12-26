import { ROLE_LABELS, stagesFor, type HouseSummary } from '@sitecord/shared'
import { ArrowRight, Plus } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { MyJoins } from './joins.tsx'
import { useArchiveHouse, useArchivedHouses, useHouses, useMe } from '../lib/queries.ts'
import { SAMPLE_HOUSE, showScene } from '../stage/store.ts'
import { AppNav, Column } from '../Shell.tsx'
import { Button, LoadError, Message, Progress, Skeleton, cn, pill } from '../ui/basics.tsx'

export const showHouse = (h: HouseSummary) => ({
  shape: { widthFt: h.widthFt, depthFt: h.depthFt, floors: h.floors },
  built: h.stageIndex + h.stageProgress / 100,
  highlight: true,
})

export function Houses() {
  const { data: me } = useMe()
  const { data, error, refetch } = useHouses()
  const [seen, setSeen] = useState(0)
  const house = data?.[seen]
  // The 3D scene rebuilds itself into whichever house is pointed at.
  useEffect(() => {
    if (house) showScene('house', showHouse(house))
    else showScene('house', { shape: SAMPLE_HOUSE, built: 1, highlight: false })
  }, [house])
  return (
    <>
      <AppNav />
      <Column wide>
        <h1 className="display rise text-5xl sm:text-6xl xl:text-7xl">Hello, {me?.name.split(' ')[0]}</h1>
        <div className="mt-8 max-w-lg">
          <MyJoins />
          {error && !data ? (
            <LoadError error={error} retry={refetch} />
          ) : !data ? (
            <Skeleton className="h-64" />
          ) : data.length === 0 ? (
            <Message
              title="Add your first house"
              action={
                <Link to="/new" className={pill('primary')}>
                  <Plus size={18} aria-hidden /> Add a house
                </Link>
              }
            >
              Choose the plot and the floors, and watch it take shape. If someone is adding you to theirs, it will appear here by itself.
            </Message>
          ) : (
            <ul className="flex flex-col gap-4">
              {data.map((h, i) => {
                const built = h.percent
                return (
                  <li key={h.id} className="rise" style={{ '--i': i + 1 } as CSSProperties}>
                    <Link to={`/h/${h.id}`} onPointerEnter={() => setSeen(i)} onFocus={() => setSeen(i)} className={cn('glass group block p-6 transition duration-700 ease-out', i !== seen && 'lg:opacity-80')}>
                      <span className="flex items-end justify-between gap-4">
                        <span className="min-w-0">
                          <span className="text-sm font-bold text-ink-2">{ROLE_LABELS[h.role]}</span>
                          <span className="display block truncate py-1 text-3xl">{h.name}</span>
                          <span className="block truncate text-ink-2">
                            {stagesFor(h.floors)[h.stageIndex]}, {h.city}
                          </span>
                        </span>
                        <span className="figure shrink-0 text-6xl">
                          {built}
                          <span className="text-3xl">%</span>
                        </span>
                      </span>
                      <span className="mt-5 flex items-center gap-4">
                        <span className="flex-1">
                          <Progress value={built} label={`${h.name} progress`} />
                        </span>
                        <ArrowRight size={18} aria-hidden className="transition duration-500 group-hover:translate-x-1" />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {!!data?.length && (
            <Link to="/new" className={pill('primary', 'mt-6')}>
              <Plus size={18} aria-hidden /> Add a house
            </Link>
          )}
          <Archived />
          <p className="mt-10 text-ink-2">
            Do you inspect houses?{' '}
            <Link to="/inspector" className="inline-block py-1 font-bold text-accent-text underline underline-offset-4">
              List yourself as an inspector
            </Link>
          </p>
        </div>
      </Column>
    </>
  )
}

function Archived() {
  const { data } = useArchivedHouses()
  const restore = useArchiveHouse()
  if (!data?.length) return null
  return (
    <section className="mt-10">
      <h2 className="font-extrabold">Archived</h2>
      <ul className="mt-2 divide-y divide-line">
        {data.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-4 py-2">
            <span className="min-w-0 truncate">{h.name}</span>
            <Button variant="plain" className="min-h-11 shrink-0 px-5!" busy={restore.isPending && restore.variables.id === h.id} onClick={() => restore.mutate({ id: h.id, restore: true })}>
              Restore
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
