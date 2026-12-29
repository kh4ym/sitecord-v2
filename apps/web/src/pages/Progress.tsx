import { WORK_LABELS, stageKeys, stagesFor, type House, type Task } from '@sitecord/shared'
import { Check, ChevronDown, Circle, CircleCheck, CircleDot, Clock, MessageCircle, Minus, ShieldCheck, TriangleAlert, UserPlus, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { timeAgo } from '../lib/format.ts'
import { hasContractor } from '../lib/house.ts'
import { t, tw } from '../lib/lang.ts'
import { useUpdateHouse, useWork } from '../lib/queries.ts'
import { gapsIn } from '../lib/trades.ts'
import { Column } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, LoadError, Progress as Bar, Skeleton, cn, pill } from '../ui/basics.tsx'
import { Card, SendProblem, Title } from '../ui/page.tsx'
import { showHouse } from './Houses.tsx'
import { TradeMenu } from './TradeMenu.tsx'
import { NoInspector, UpdateList, awaitsCheck, hasInspector } from './site.tsx'

/** How the build is going, for an owner whose contractor does the work. Nothing here changes the progress. */
export function Progress({ house: h }: { house: House }) {
  const { data, error, refetch } = useWork(h.id)
  const [all, setAll] = useState(false)
  useEffect(() => showScene('open', { ...showHouse(h), lifted: true }), [h])
  const hired = hasContractor(h)
  const finished = h.percent === 100
  return (
    <Column tight>
      <Title>{t('Progress')}</Title>
      {!hired && !finished && <WhoBuilds house={h} />}
      {hired && !finished && <Gaps house={h} />}
      <Card>
        <div className="flex items-end justify-between gap-4">
          <span className="figure text-5xl sm:text-6xl">
            {h.percent}
            <span className="text-3xl">%</span>
          </span>
          <span className="pb-1 text-end leading-snug font-bold">
            {finished ? t('Finished') : tw(stagesFor(h.floors)[h.stageIndex]!)}
            {!finished && h.percent > 0 && <span className="block font-medium text-ink-2">{t('being built now')}</span>}
          </span>
        </div>
        <div className="mt-3">
          <Bar value={h.percent} label={t('How much is built')} />
        </div>
      </Card>
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-72" />
      ) : (
        <>
          {data.tasks.some(awaitsCheck) && <NoInspector house={h} />}
          {(hired || data.updates.length > 0) && (
            <Card title={t('Latest from the site')}>
              {data.updates.length === 0 && <p className="text-ink-2">{t("Nothing yet. Your contractor's photos will appear here.")}</p>}
              <UpdateList house={h} updates={all ? data.updates : data.updates.slice(0, 1)} />
              {data.updates.length > 1 && !all && (
                <Button variant="quiet" className="mt-2 -mb-2 w-full" onClick={() => setAll(true)}>
                  {t('Show more')}
                </Button>
              )}
            </Card>
          )}
          <TradeMenu house={h} tasks={data.tasks} />
          <Stages house={h} tasks={data.tasks} />
          {h.members.length > 1 && (
            <Link to={`/h/${h.id}/requests?new=1`} className={pill('plain', 'rise mt-4 w-full')}>
              <MessageCircle size={19} aria-hidden /> {t('Ask about the work')}
            </Link>
          )}
        </>
      )}
    </Column>
  )
}

/** Without a contractor nobody would report the work, so the owner says who will. */
function WhoBuilds({ house: h }: { house: House }) {
  const update = useUpdateHouse(h.id)
  return (
    <Card title={t('Who is building it?')}>
      <p className="text-ink-2">{t('Your contractor posts the photos and marks each step. You just follow along here.')}</p>
      <Link to={`/h/${h.id}/people?invite=CONTRACTOR`} className={pill('primary', 'mt-4 w-full')}>
        <UserPlus size={19} aria-hidden /> {t('Invite your contractor')}
      </Link>
      <Button variant="plain" className="mt-2 w-full" busy={update.isPending} onClick={() => update.mutate({ selfRun: true })}>
        {t("I'm running the work myself")}
      </Button>
      <p className="mt-3 text-center text-sm text-ink-2">{t('You can change this later in the house details.')}</p>
      <SendProblem error={update.error} />
    </Card>
  )
}

/** Some work has a contractor and some doesn't: the owner finds someone, or says they'll look after it. */
function Gaps({ house: h }: { house: House }) {
  const update = useUpdateHouse(h.id)
  const { data } = useWork(h.id)
  // Only work this house actually has steps for.
  const gaps = gapsIn(h).filter((w) => data?.tasks.some((x) => x.trade === w && !x.done))
  if (!gaps.length) return null
  return (
    <Card>
      <p className="font-bold">{t('Nobody is doing this yet: {$work}', { work: gaps.map((w) => WORK_LABELS[w]) })}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={`/h/${h.id}/people?invite=CONTRACTOR`} className={pill('primary', 'min-h-11 flex-1 px-4!')}>
          {t('Invite a contractor')}
        </Link>
        <Button variant="plain" className="min-h-11 flex-1 px-4!" busy={update.isPending} onClick={() => update.mutate({ selfRun: true })}>
          {t("I'll look after these myself")}
        </Button>
      </div>
      <SendProblem error={update.error} />
    </Card>
  )
}

/** What happened to a step, as a mark and a sentence. */
function storyOf(x: Task, h: House): [LucideIcon, string, string] {
  if (x.passed) return [ShieldCheck, 'text-accent-text', x.checkedAt ? t('Passed by {name}, {when}', { name: x.checkedBy ?? '', when: timeAgo(x.checkedAt) }) : t('Passed by {name}', { name: x.checkedBy ?? '' })]
  if (x.passed === false && !x.done) return [TriangleAlert, 'text-danger', t('Fix: {note}', { note: x.checkNote ?? '' })]
  if (!x.done) return [Minus, 'text-ink-3', t('Not done')]
  if (awaitsCheck(x) && hasInspector(h)) return [Clock, 'text-ink-2', t('Finished {when}, waiting for the inspector', { when: timeAgo(x.doneAt!) })]
  return [Check, 'text-accent-text', x.doneBy ? t('Finished by {name}, {when}', { name: x.doneBy, when: timeAgo(x.doneAt!) }) : t('Done before SiteCord')]
}

export function Stages({ house, tasks }: { house: House; tasks: Task[] }) {
  const keys = stageKeys(house.floors)
  const [open, setOpen] = useState(keys.find((k) => tasks.some((x) => x.stage === k && !x.done)) ?? '')
  return (
    <Card title={t('Stages')} list>
      <ol>
        {keys.map((key, i) => {
          const mine = tasks.filter((x) => x.stage === key)
          if (!mine.length) return null
          const done = mine.filter((x) => x.done).length
          const complete = done === mine.length
          const Mark = complete ? CircleCheck : done > 0 || i === house.stageIndex ? CircleDot : Circle
          const isOpen = open === key
          return (
            <li key={key}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : key)} className="flex min-h-12 w-full items-center gap-3 rounded-full px-3 text-start transition hover:bg-sunken">
                <Mark size={22} aria-hidden className={cn('shrink-0', Mark === Circle ? 'text-ink-3' : 'text-accent-text')} />
                <span className="flex-1 font-bold">{tw(stagesFor(house.floors)[i]!)}</span>
                <span className="text-sm text-ink-2">{complete ? t('Done') : done ? t('{n} of {total}', { n: done, total: mine.length }) : t('Not started')}</span>
                <ChevronDown size={18} aria-hidden className={cn('text-ink-3 transition duration-500', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <ul className="rise flex flex-col gap-3 pt-1 pb-4 ps-7 pe-3">
                  {mine.map((x) => {
                    const [Icon, colour, words] = storyOf(x, house)
                    return (
                      <li key={x.id} className="flex items-start gap-3 leading-snug">
                        <Icon size={20} aria-hidden className={cn('mt-0.5 shrink-0', colour)} />
                        <span className="min-w-0">
                          <span className="block break-words" dir="auto">{tw(x.title)}</span>
                          <span className={cn('block text-sm break-words', x.passed === false && !x.done ? 'font-bold text-danger' : 'text-ink-2')}>{words}</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
