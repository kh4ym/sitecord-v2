import { list, money, t, tw } from '../lib/lang.ts'
import { COST_CATEGORIES, can, costEditSchema, costSchema, parseMoney, type Cost, type CostCategory, type House, type Money as MoneyData } from '@sitecord/shared'
import { ChevronDown, ReceiptText } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { dayOf } from '../lib/format.ts'
import { useMoney, useSend } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, Field, LoadError, Progress, Skeleton, cn } from '../ui/basics.tsx'
import { Choice } from '../ui/controls.tsx'
import { Card, SendProblem, TextArea, Title, useNewId, usePanel } from '../ui/page.tsx'
import { problemsIn, placeholders } from '../lib/check.ts'
import { post } from '../lib/outbox.ts'
import { Pending } from '../ui/Pending.tsx'
import { Panel } from '../ui/Panel.tsx'
import { NO_PHOTOS, PhotoPicker, PhotoRow } from '../ui/Photos.tsx'

/** Whether this person mostly approves costs, and only adds what they paid themselves. */
export const ownCosts = (h: House) => can(h.role, 'decide') && !h.forClient

export function Money() {
  const h = useCurrentHouse()
  return can(h.role, 'viewMoney') ? <MoneyPage house={h} /> : <Navigate to={`/h/${h.id}`} replace />
}

function MoneyPage({ house: h }: { house: House }) {
  const { data, error, refetch } = useMoney(h.id)
  const [adding, setAdding] = usePanel('new')
  const [editing, setEditing] = useState<Cost | null>(null)
  useEffect(() => showScene('money'), [])
  const whole = can(h.role, 'viewBudget')
  const left = data?.budgetPaisa ? data.budgetPaisa - data.approvedPaisa : null
  const pending = data?.costs.filter((c) => c.status === 'PENDING') ?? []
  const decided = data?.costs.filter((c) => c.status !== 'PENDING') ?? []
  // The panel is opened with 1, or with the agreed extra the cost is for.
  const extra = data?.extras.find((e) => e.id === adding)
  const add = ownCosts(h) ? t('Add a cost you paid') : t('Add a cost')
  return (
    <Column tight>
      <Title>{t('Money')}</Title>
      <Button className="rise mt-6 w-full" onClick={() => setAdding('1')}>
        <ReceiptText size={19} aria-hidden /> {add}
      </Button>
      {ownCosts(h) && <p className="rise mt-2 px-2 text-sm text-ink-2">{t('Only what you paid yourself. Your contractor adds the rest, and you approve it.')}</p>}
      <Pending houseId={h.id} kinds={['cost']} />
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-72" />
      ) : (
        <>
          <Card>
            <p className="font-bold text-ink-2">{whole ? t('Spent so far') : t('Your approved costs')}</p>
            <p className="figure mt-1 text-5xl">{money(data.approvedPaisa)}</p>
            {left !== null && (
              <>
                <div className="mt-4">
                  <Progress value={Math.min(100, Math.round((data.approvedPaisa / data.budgetPaisa!) * 100))} label={t('Budget spent')} />
                </div>
                <p className={cn('mt-3', left < 0 ? 'font-bold text-danger' : 'text-ink-2')}>
                  {left < 0 ? t('{#money} over your budget of {#budget}', { money: -left, budget: data.budgetPaisa! }) : t('{#money} left of {#budget}', { money: left, budget: data.budgetPaisa! })}
                </p>
              </>
            )}
            {can(h.role, 'manageHouse') && !data.budgetPaisa && (
              <Link to={`/h/${h.id}/details`} className="mt-2 inline-block py-1 font-bold text-accent-text underline underline-offset-4">
                {t('Set a budget')}
              </Link>
            )}
            {whole && data.byCategory.length > 1 && (
              <dl className="mt-4 border-t border-line pt-3">
                {data.byCategory.map((c) => (
                  <div key={c.category} className="flex justify-between gap-4 py-1">
                    <dt className="text-ink-2">{tw(COST_CATEGORIES[c.category])}</dt>
                    <dd className="font-bold tabular-nums">{money(c.paisa)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
          {data.extras.length > 0 && (
            <Card title={t('Agreed extras')} list>
              <p className="px-3 pb-2 text-ink-2">{t('The owner said yes to these. They count as spent once the cost is added.')}</p>
              <ul>
                {data.extras.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block font-bold break-words" dir="auto">{e.title}</span>
                      <span className="block text-sm text-ink-2">{list([money(e.amountPaisa), e.author])}</span>
                    </span>
                    <Button variant="plain" className="min-h-11 px-5!" onClick={() => setAdding(e.id)}>
                      {t('Add its cost')}
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {pending.length > 0 && (
            <Card title={t('Waiting for approval')} list>
              <CostList house={h} costs={pending} edit={setEditing} />
            </Card>
          )}
          <Card title={t('Costs')} list>
            {decided.length ? <CostList house={h} costs={decided} edit={setEditing} /> : <p className="px-3 pb-3 text-ink-2">{t('Nothing yet.')}</p>}
          </Card>
        </>
      )}
      <Panel open={!!adding} onClose={() => setAdding(null)} title={add}>
        <CostForm house={h} extra={extra} close={() => setAdding(null)} />
      </Panel>
      <Panel open={!!editing} onClose={() => setEditing(null)} title={t('Correct this cost')}>
        {editing && <CostForm house={h} cost={editing} close={() => setEditing(null)} />}
      </Panel>
    </Column>
  )
}

const CostList = ({ house, costs, edit }: { house: House; costs: Cost[]; edit: (c: Cost) => void }) => (
  <ul>
    {costs.map((c) => (
      <CostRow key={c.id} house={house} cost={c} edit={() => edit(c)} />
    ))}
  </ul>
)

function CostRow({ house, cost: c, edit }: { house: House; cost: Cost; edit: () => void }) {
  const send = useSend()
  const decides = can(house.role, 'decide')
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<'why' | 'sure' | null>(null)
  const [note, setNote] = useState('')
  const path = `/houses/${house.id}/costs/${c.id}`
  // The amount goes along, so a cost corrected a moment ago can't be approved unseen.
  const decide = (approve: boolean) => send.mutate({ path: `${path}/decide`, body: { approve, amountPaisa: c.amountPaisa, note: approve ? '' : note } }, { onSuccess: () => (setStep(null), setNote('')) })
  const pending = c.status === 'PENDING'
  const showButtons = decides && (pending || open)
  // Whoever added it can put it right until it is approved. A declined one asks for that at once.
  const fixes = c.mine && !decides && c.status !== 'APPROVED' && (open || c.status === 'DECLINED')
  return (
    <li className="rounded-3xl">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 rounded-3xl px-3 py-2 text-start transition hover:bg-sunken">
        <span className="min-w-0 flex-1 leading-snug">
          <span className={cn('block font-bold break-words', c.status === 'DECLINED' && 'text-ink-2 line-through')} dir="auto">{c.what}</span>
          <span className="block text-sm text-ink-2">
            {list([dayOf(c.spentOn), c.addedBy])}
          </span>
          {c.note && <span className="block text-sm font-bold break-words text-danger" dir="auto">{t('Declined: {note}', { note: c.note })}</span>}
        </span>
        <span className="shrink-0 text-end leading-snug">
          <span className="block font-extrabold tabular-nums">{money(c.amountPaisa)}</span>
          {c.status === 'DECLINED' && !c.note && <span className="block text-sm font-bold text-danger">{t('Declined')}</span>}
        </span>
        <ChevronDown size={18} aria-hidden className={cn('shrink-0 text-ink-3 transition duration-500', open && 'rotate-180')} />
      </button>
      {(open || showButtons || fixes) && (
        <div className="px-3 pb-3">
          {open && (c.photos.length ? <PhotoRow houseId={house.id} ids={c.photos} alt={t('Receipt')} /> : <p className="mt-1 text-sm text-ink-2">{list([tw(COST_CATEGORIES[c.category]), t('no receipt photo')])}</p>)}
          {step === 'why' && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                decide(false)
              }}
              className="rise mt-3 flex flex-col gap-3"
            >
              <TextArea label={t("What's wrong with it?")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoFocus error={note.trim() ? undefined : send.error?.fields.note} />
              <p className="ms-4 text-sm text-ink-2">{t('They see this, so they can put it right.')}</p>
              <div className="flex gap-2">
                <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => (send.reset(), setStep(null))}>
                  {t('Cancel')}
                </Button>
                <Button type="submit" variant="dark" className="min-h-11 flex-1 px-3!" busy={send.isPending}>
                  {pending ? t('Decline') : t('Take this cost out')}
                </Button>
              </div>
            </form>
          )}
          {step === 'sure' && (
            <div className="rise mt-3">
              <p className="mb-2 text-ink-2">{t('Take this cost back? It will not be sent to the owner.')}</p>
              <div className="flex gap-2">
                <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => setStep(null)}>
                  {t('Keep it')}
                </Button>
                <Button variant="dark" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => send.mutate({ path, method: 'DELETE' })}>
                  {t('Take it back')}
                </Button>
              </div>
            </div>
          )}
          {fixes && !step && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => setStep('sure')}>
                {t('Take it back')}
              </Button>
              <Button variant={pending ? 'plain' : 'primary'} className="min-h-11 flex-1 px-3!" onClick={edit}>
                {pending ? t('Correct') : t('Correct and send again')}
              </Button>
            </div>
          )}
          {showButtons && !step && (
            <div className="mt-3 flex flex-wrap gap-2">
              {c.mine && c.status === 'APPROVED' && (
                <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={edit}>
                  {t('Correct')}
                </Button>
              )}
              {c.status !== 'DECLINED' && (
                <Button variant="plain" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => (c.mine ? decide(false) : setStep('why'))}>
                  {pending ? t('Decline') : t('Take this cost out')}
                </Button>
              )}
              {c.status !== 'APPROVED' && (
                <Button className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => decide(true)}>
                  {pending ? t('Approve') : t('Approve it after all')}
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

/** Adds a cost, or corrects one already sent. */
function CostForm({ house, cost, extra, close }: { house: House; cost?: Cost; extra?: MoneyData['extras'][number]; close: () => void }) {
  const id = useNewId()
  const send = useSend()
  const start = cost ?? extra
  const owner = can(house.role, 'decide')
  const [photos, setPhotos] = useState(NO_PHOTOS)
  const [amount, setAmount] = useState(start ? (start.amountPaisa / 100).toLocaleString('en-IN') : '')
  const [what, setWhat] = useState(cost?.what ?? extra?.title ?? '')
  const [category, setCategory] = useState<CostCategory>(cost?.category ?? 'MATERIALS')
  const [spentOn, setSpentOn] = useState(cost?.spentOn ?? today)
  const [tried, setTried] = useState(false)
  const paisa = parseMoney(amount)
  const fields = { what, category, amountPaisa: paisa, spentOn }
  const body = { ...fields, id, requestId: extra?.id ?? null }
  const found = cost ? problemsIn(costEditSchema, fields) : problemsIn(costSchema, { ...body, photoIds: placeholders(photos.blobs) })
  const problems: Record<string, string> = { ...send.error?.fields, ...(tried && found) }
  const noReceipt = !cost && !owner && !photos.blobs.length
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (noReceipt || found) return
    if (cost) return send.mutate({ path: `/houses/${house.id}/costs/${cost.id}`, method: 'PATCH', body: fields }, { onSuccess: close })
    post({ id, houseId: house.id, kind: 'cost', title: what.trim(), path: `/houses/${house.id}/costs`, body, photos: photos.blobs })
    close()
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field label={t('How much?')} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t('45,000 or 2.5 lakh')} autoComplete="off" error={tried && !paisa ? t('Type an amount, such as 45,000') : problems.amountPaisa} hint={paisa ? t("That's {#money}", { money: paisa }) : undefined} />
      <Field label={t('What for?')} value={what} onChange={(e) => setWhat(e.target.value)} placeholder={t('Cement, 200 bags')} maxLength={120} error={problems.what} />
      {!cost && <PhotoPicker onChange={setPhotos} label={owner ? t('Photo of the receipt (optional)') : t('Photo of the receipt')} error={tried && noReceipt ? t('Add a photo of the receipt') : undefined} />}
      <Choice label={t('Type')} value={category} onChange={setCategory} options={(Object.keys(COST_CATEGORIES) as CostCategory[]).map((value) => ({ value, label: tw(COST_CATEGORIES[value]) }))} />
      <Field label={t('Date')} type="date" max={today()} value={spentOn} onChange={(e) => setSpentOn(e.target.value)} error={problems.spentOn} />
      <SendProblem error={send.error} />
      <Button type="submit" busy={photos.busy || send.isPending}>
        {cost ? (cost.status === 'DECLINED' ? t('Send for approval') : t('Save changes')) : owner ? t('Add cost') : t('Send for approval')}
      </Button>
    </form>
  )
}
