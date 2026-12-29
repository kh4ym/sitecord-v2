import { list, scriptOf, t, tm, tw } from '../lib/lang.ts'
import { can, mayIn, stagesFor, type HomeFeed, type House } from '@sitecord/shared'
import { Camera, ChevronRight, MessageCircle, ReceiptText, Send, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { timeAgo } from '../lib/format.ts'
import { useHome } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, LoadError, Progress, Skeleton, pill } from '../ui/basics.tsx'
import { Card, Title } from '../ui/page.tsx'
import { follows, hasContractor, plotText } from '../lib/house.ts'
import { Pending } from '../ui/Pending.tsx'
import { showHouse } from './Houses.tsx'
import { ownCosts } from './Money.tsx'
import { Setup } from './Setup.tsx'

/** The four everyday actions, less any this person's role doesn't have. */
const actionsFor = (h: House) => {
  const alone = can(h.role, 'managePeople') && !h.forClient && !h.selfRun && h.percent < 100 && !hasContractor(h)
  return [
    // Costs and updates are the contractor's job, so an owner without one starts there.
    ...(alone ? [{ to: 'people?invite=CONTRACTOR', label: t('Invite your contractor'), icon: UserPlus }] : []),
    ...(mayIn(h, 'doWork') ? [{ to: 'build?new=1', label: t('Add an update'), icon: Camera }] : []),
    ...(can(h.role, 'addCost') && !follows(h) ? [{ to: 'money?new=1', label: ownCosts(h) ? t('Add a cost you paid') : t('Add a cost'), icon: ReceiptText }] : []),
    { to: 'requests?new=1', label: t('Ask something'), icon: MessageCircle },
    ...(can(h.role, 'managePeople') && !alone ? [{ to: 'people?invite=1', label: t('Invite someone'), icon: UserPlus }] : []),
  ]
}

export function HouseHome() {
  const h = useCurrentHouse()
  const { data, error, refetch } = useHome(h.id)
  const [all, setAll] = useState(false)
  const owner = can(h.role, 'manageHouse')
  const finished = h.percent === 100
  useEffect(() => showScene('house', showHouse(h)), [h])
  return (
    <Column tight>
      <Title>
        <span dir="auto" lang={scriptOf(h.name)} className="display block">
          {h.name}
        </span>
      </Title>
      <p className="rise mt-1.5 text-ink-2 sm:mt-3">
        {list([h.area, tw(h.city), plotText(h.widthFt, h.depthFt), h.budgetPaisa !== null && t('budget {#money}', { money: h.budgetPaisa })])}
      </p>

      <Card className="mt-4 sm:mt-6">
        <Link to="build" className="block">
          <span className="flex items-end justify-between gap-4">
            <span className="figure text-5xl sm:text-7xl">
              {h.percent}
              <span className="text-3xl sm:text-4xl">%</span>
            </span>
            <span className="pb-1 text-end leading-snug font-bold">
              {finished ? t('Finished') : tw(stagesFor(h.floors)[h.stageIndex]!)}
              {!finished && <span className="block font-medium text-ink-2">{t('being built now')}</span>}
            </span>
          </span>
          <span className="mt-3 block sm:mt-5">
            <Progress value={h.percent} label={t('How much is built')} />
          </span>
        </Link>
      </Card>

      {h.forClient && owner && (
        <Card title={t('Send this house to its owner')}>
          <p className="text-ink-2">{t('You set it up for them. Once they join, the house and its money are theirs to decide.')}</p>
          <Link to="people?invite=OWNER" className={pill('primary', 'mt-4 w-full')}>
            <Send size={18} aria-hidden className="rtl:-scale-x-100" /> {t('Send the link')}
          </Link>
        </Card>
      )}
      {owner && data && <NeedsYou waiting={data.waiting} title={t('Needs your answer')} />}
      <Pending houseId={h.id} />

      <nav aria-label={t('Actions')} className="rise mt-4 grid grid-cols-2 gap-3">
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
          {!owner && data.waiting.length > 0 && <NeedsYou waiting={data.waiting} />}
          {owner && <Setup house={h} />}
          {data.recent.length > 0 && (
            <Card title={t('What happened')}>
              <ol className="flex flex-col gap-3">
                {data.recent.slice(0, all ? undefined : 4).map((e) => (
                  <li key={e.id} className="leading-snug">
                    <span className="block break-words">{e.msg ? tm(e.msg) : e.text}</span>
                    <span className="text-sm text-ink-3">{timeAgo(e.createdAt)}</span>
                  </li>
                ))}
              </ol>
              {data.recent.length > 4 && !all && (
                <Button variant="quiet" className="mt-2 -mb-2 w-full" onClick={() => setAll(true)}>
                  {t('Show more')}
                </Button>
              )}
            </Card>
          )}
        </>
      )}
      {owner && (
        <Link to="details" className={pill('plain', 'mt-4 self-start')}>
          {t('Edit house details')}
        </Link>
      )}
    </Column>
  )
}

function NeedsYou({ waiting, title = t('Needs you') }: { waiting: HomeFeed['waiting']; title?: string }) {
  if (!waiting.length)
    return (
      <Card title={title}>
        <p className="text-ink-2">{t('Nothing needs you right now.')}</p>
      </Card>
    )
  return (
    <Card title={title} aside={waiting.length > 0 && <span className="me-1 grid h-7 min-w-7 place-items-center rounded-full bg-accent px-2 text-sm font-extrabold text-white">{waiting.length}</span>} list>
      <ul>
        {waiting.map((w) => (
          <li key={w.key}>
            <Link to={w.link} className="flex min-h-14 items-center gap-3 rounded-3xl px-3 py-2 transition hover:bg-sunken">
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block font-bold" dir="auto">{tm(w.title)}</span>
                <span className="block text-sm text-ink-2">{tm(w.detail)}</span>
              </span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3 rtl:-scale-x-100" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
