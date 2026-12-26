import { COST_CATEGORIES, can, formatMoney, parseMoney, type Cost, type CostCategory, type House } from '@sitecord/shared'
import { ChevronDown, ReceiptText } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { dayOf } from '../lib/format.ts'
import { useMoney, useSend } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, Field, LoadError, Progress, Skeleton, cn } from '../ui/basics.tsx'
import { Choice } from '../ui/controls.tsx'
import { Card, SendProblem, Title, useNewId, usePanel } from '../ui/page.tsx'
import { Panel } from '../ui/Panel.tsx'
import { NO_PHOTOS, PhotoPicker, PhotoRow } from '../ui/Photos.tsx'

export function Money() {
  const h = useCurrentHouse()
  return can(h.role, 'viewMoney') ? <MoneyPage house={h} /> : <Navigate to={`/h/${h.id}`} replace />
}

function MoneyPage({ house: h }: { house: House }) {
  const { data, error, refetch } = useMoney(h.id)
  const [adding, setAdding] = usePanel('new')
  useEffect(() => showScene('money'), [])
  const whole = can(h.role, 'viewBudget')
  const left = data?.budgetPaisa ? data.budgetPaisa - data.approvedPaisa : null
  const pending = data?.costs.filter((c) => c.status === 'PENDING') ?? []
  const decided = data?.costs.filter((c) => c.status !== 'PENDING') ?? []
  return (
    <Column tight>
      <Title>Money</Title>
      <Button className="rise mt-6 w-full" onClick={() => setAdding('1')}>
        <ReceiptText size={19} aria-hidden /> Add a cost
      </Button>
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-72" />
      ) : (
        <>
          <Card>
            <p className="font-bold text-ink-2">{whole ? 'Spent so far' : 'Your approved costs'}</p>
            <p className="figure mt-1 text-5xl">{formatMoney(data.approvedPaisa)}</p>
            {left !== null && (
              <>
                <div className="mt-4">
                  <Progress value={Math.min(100, Math.round((data.approvedPaisa / data.budgetPaisa!) * 100))} label="Budget spent" />
                </div>
                <p className={cn('mt-3', left < 0 ? 'font-bold text-danger' : 'text-ink-2')}>
                  {left < 0 ? `${formatMoney(-left)} over` : `${formatMoney(left)} left of`} {left < 0 ? 'your budget of' : ''} {formatMoney(data.budgetPaisa!)}
                </p>
              </>
            )}
            {can(h.role, 'manageHouse') && !data.budgetPaisa && (
              <Link to={`/h/${h.id}/details`} className="mt-2 inline-block py-1 font-bold text-accent-text underline underline-offset-4">
                Set a budget
              </Link>
            )}
            {whole && data.byCategory.length > 1 && (
              <dl className="mt-4 border-t border-line pt-3">
                {data.byCategory.map((c) => (
                  <div key={c.category} className="flex justify-between gap-4 py-1">
                    <dt className="text-ink-2">{COST_CATEGORIES[c.category]}</dt>
                    <dd className="font-bold tabular-nums">{formatMoney(c.paisa)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
          {pending.length > 0 && (
            <Card title="Waiting for approval" list>
              <CostList house={h} costs={pending} />
            </Card>
          )}
          <Card title="Costs" list>
            {decided.length ? <CostList house={h} costs={decided} /> : <p className="px-3 pb-3 text-ink-2">Nothing yet.</p>}
          </Card>
        </>
      )}
      <Panel open={!!adding} onClose={() => setAdding(null)} title="Add a cost">
        <CostForm house={h} close={() => setAdding(null)} />
      </Panel>
    </Column>
  )
}

const CostList = ({ house, costs }: { house: House; costs: Cost[] }) => (
  <ul>
    {costs.map((c) => (
      <CostRow key={c.id} house={house} cost={c} />
    ))}
  </ul>
)

function CostRow({ house, cost: c }: { house: House; cost: Cost }) {
  const send = useSend()
  const decides = can(house.role, 'decide')
  const [open, setOpen] = useState(false)
  const decide = (approve: boolean) => send.mutate({ path: `/houses/${house.id}/costs/${c.id}/decide`, body: { approve } })
  const pending = c.status === 'PENDING'
  const showButtons = decides && (pending || open)
  return (
    <li className="rounded-3xl">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 rounded-3xl px-3 py-2 text-left transition hover:bg-sunken">
        <span className="min-w-0 flex-1 leading-snug">
          <span className={cn('block font-bold break-words', c.status === 'DECLINED' && 'text-ink-2 line-through')}>{c.what}</span>
          <span className="block text-sm text-ink-2">
            {dayOf(c.spentOn)}, {c.addedBy}
          </span>
        </span>
        <span className="shrink-0 text-right leading-snug">
          <span className="block font-extrabold tabular-nums">{formatMoney(c.amountPaisa)}</span>
          {c.status === 'DECLINED' && <span className="block text-sm font-bold text-danger">Declined</span>}
        </span>
        <ChevronDown size={18} aria-hidden className={cn('shrink-0 text-ink-3 transition duration-500', open && 'rotate-180')} />
      </button>
      {(open || showButtons) && (
        <div className="px-3 pb-3">
          {open && (c.photos.length ? <PhotoRow houseId={house.id} ids={c.photos} alt={`Receipt for ${c.what}`} /> : <p className="mt-1 text-sm text-ink-2">{COST_CATEGORIES[c.category]}, no receipt photo</p>)}
          {showButtons && (
            <div className="mt-3 flex gap-2">
              {c.status !== 'DECLINED' && (
                <Button variant="plain" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => decide(false)}>
                  {pending ? 'Decline' : 'Take this cost out'}
                </Button>
              )}
              {c.status !== 'APPROVED' && (
                <Button className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => decide(true)}>
                  {pending ? 'Approve' : 'Approve it after all'}
                </Button>
              )}
            </div>
          )}
          <SendProblem error={send.error} />
        </div>
      )}
    </li>
  )
}

/** Today where this person is, not in London. */
const today = () => new Date().toLocaleDateString('en-CA')

function CostForm({ house, close }: { house: House; close: () => void }) {
  const id = useNewId()
  const send = useSend()
  const owner = can(house.role, 'decide')
  const [photos, setPhotos] = useState(NO_PHOTOS)
  const [amount, setAmount] = useState('')
  const [what, setWhat] = useState('')
  const [category, setCategory] = useState<CostCategory>('MATERIALS')
  const [spentOn, setSpentOn] = useState(today)
  const [tried, setTried] = useState(false)
  const paisa = parseMoney(amount)
  const errors = send.error?.fields ?? {}
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (paisa) send.mutate({ path: `/houses/${house.id}/costs`, body: { id, what, category, amountPaisa: paisa, spentOn, photoIds: photos.ids } }, { onSuccess: close })
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field label="How much?" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="45,000 or 2.5 lakh" autoComplete="off" error={tried && !paisa ? 'Type an amount, such as 45,000' : errors.amountPaisa} hint={paisa ? `That's ${formatMoney(paisa)}` : undefined} />
      <Field label="What for?" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Cement, 200 bags" maxLength={120} error={errors.what} />
      <PhotoPicker houseId={house.id} onChange={setPhotos} label={owner ? 'Photo of the receipt (optional)' : 'Photo of the receipt'} error={photos.ids.length ? undefined : errors.photoIds} />
      <Choice label="Type" value={category} onChange={setCategory} options={(Object.keys(COST_CATEGORIES) as CostCategory[]).map((value) => ({ value, label: COST_CATEGORIES[value] }))} />
      <Field label="Date" type="date" max={today()} value={spentOn} onChange={(e) => setSpentOn(e.target.value)} error={errors.spentOn} />
      <SendProblem error={send.error} />
      <Button type="submit" busy={send.isPending || photos.sending}>
        {photos.sending ? 'Sending photo' : owner ? 'Add cost' : 'Send for approval'}
      </Button>
    </form>
  )
}
