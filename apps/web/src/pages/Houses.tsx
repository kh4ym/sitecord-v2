import { ROLE_LABELS, percentBuilt, stagesFor, type HouseSummary } from '@sitecord/shared'
import { ArrowRight } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useHouses, useMe } from '../lib/queries.ts'
import { SAMPLE_HOUSE, showScene } from '../stage/store.ts'
import { AppNav, Column } from '../Shell.tsx'
import { LoadError, Message, Progress, Skeleton, cn } from '../ui/basics.tsx'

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
          {error && !data ? (
            <LoadError error={error} retry={refetch} />
          ) : !data ? (
            <Skeleton className="h-64" />
          ) : data.length === 0 ? (
            <Message title="No houses yet">Houses you own or are invited to will appear here. Creating one arrives in the next update.</Message>
          ) : (
            <ul className="flex flex-col gap-4">
              {data.map((h, i) => {
                const built = percentBuilt(h.floors, h.stageIndex, h.stageProgress)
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
        </div>
      </Column>
    </>
  )
}
