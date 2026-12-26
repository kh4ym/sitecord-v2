import { list, money, t, tm, tw } from '../lib/lang.ts'
import { REQUEST_KINDS, can, parseMoney, requestSchema, type House, type RequestDetail, type RequestKind, type RequestSummary } from '@sitecord/shared'
import { ChevronRight, MessageCircle, Send } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { timeAgo } from '../lib/format.ts'
import { useNotifications, useRequest, useRequests, useSend } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, Field, LoadError, Skeleton, cn, pill } from '../ui/basics.tsx'
import { Choice } from '../ui/controls.tsx'
import { Card, SendProblem, TextArea, Title, useNewId, usePanel } from '../ui/page.tsx'
import { problemsIn, placeholders } from '../lib/check.ts'
import { post, useOutbox } from '../lib/outbox.ts'
import { Pending } from '../ui/Pending.tsx'
import { Panel } from '../ui/Panel.tsx'
import { NO_PHOTOS, PhotoPicker, PhotoRow } from '../ui/Photos.tsx'

const STATUS = { OPEN: null, APPROVED: 'Yes', DECLINED: 'No', DONE: 'Closed' }

export function Requests() {
  const h = useCurrentHouse()
  const { data: alerts } = useNotifications()
  const { data, error, refetch } = useRequests(h.id)
  const [adding, setAdding] = usePanel('new')
  const [open, setOpen] = usePanel('open')
  // The phone in the scene shows this person's real notifications, as they arrive.
  useEffect(() => showScene('alerts', alerts ? { notes: alerts.items.slice(0, 4).map((n) => (n.msg ? { title: tm(n.msg.title), body: n.msg.body && tm(n.msg.body) } : n)).map(({ title, body }) => ({ title, body })) } : {}), [alerts])
  const active = data?.filter((r) => r.status === 'OPEN') ?? []
  const closed = data?.filter((r) => r.status !== 'OPEN') ?? []
  return (
    <Column tight>
      <Title>{t('Requests')}</Title>
      <Button className="rise mt-6 w-full" onClick={() => setAdding('1')}>
        <MessageCircle size={19} aria-hidden /> {t('Ask something')}
      </Button>
      <Pending houseId={h.id} kinds={['request', 'reply']} />
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-60" />
      ) : (
        <>
          <Card title={t('Open')} list>
            {active.length ? <List items={active} open={setOpen} /> : <p className="px-3 pb-3 text-ink-2">{t('Nothing is waiting.')}</p>}
          </Card>
          {closed.length > 0 && (
            <Card title={t('Closed')} list>
              <List items={closed} open={setOpen} />
            </Card>
          )}
        </>
      )}
      <Panel open={!!adding} onClose={() => setAdding(null)} title={t('Ask something')}>
        <AskForm house={h} close={() => setAdding(null)} />
      </Panel>
      <Panel open={!!open} onClose={() => setOpen(null)} title={t('Request')}>
        {open && <Conversation house={h} id={open} />}
      </Panel>
    </Column>
  )
}

const List = ({ items, open }: { items: RequestSummary[]; open: (id: string) => void }) => (
  <ul>
    {items.map((r) => (
      <li key={r.id}>
        <button type="button" onClick={() => open(r.id)} className="flex min-h-14 w-full items-center gap-3 rounded-3xl px-3 py-2 text-start transition hover:bg-sunken">
          <span className="min-w-0 flex-1 leading-snug">
            <span className={cn('block text-sm font-bold', r.kind === 'PROBLEM' && r.status === 'OPEN' ? 'text-danger' : 'text-ink-2')}>{tw(REQUEST_KINDS[r.kind])}</span>
            <span className="block font-bold break-words" dir="auto">{r.title}</span>
            <span className="block text-sm text-ink-2">
              {list([r.mine ? t('You') : r.author, timeAgo(r.createdAt), r.replies > 0 && (r.replies === 1 ? t('1 reply') : t('{n} replies', { n: r.replies }))])}
            </span>
          </span>
          {STATUS[r.status] && <Badge status={r.status} />}
          <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3 rtl:-scale-x-100" />
        </button>
      </li>
    ))}
  </ul>
)
const Badge = ({ status }: { status: RequestSummary['status'] }) => (
  <span className={cn('shrink-0 rounded-full px-3 py-1 text-sm font-extrabold', status === 'APPROVED' ? 'bg-accent-soft text-accent-text' : status === 'DECLINED' ? 'bg-danger-soft text-danger' : 'bg-sunken text-ink-2')}>{tw(STATUS[status] ?? '')}</span>
)

const EXAMPLE = { PROBLEM: 'Crack above the front door', APPROVAL: 'Move the kitchen window', QUESTION: 'Which tiles for the porch?' } as const

function AskForm({ house, close }: { house: House; close: () => void }) {
  const id = useNewId()
  const owner = can(house.role, 'decide')
  const [kind, setKind] = useState<RequestKind>('QUESTION')
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [amount, setAmount] = useState('')
  const [photos, setPhotos] = useState(NO_PHOTOS)
  const [tried, setTried] = useState(false)
  const priced = kind === 'APPROVAL' && can(house.role, 'viewMoney') && !!amount.trim()
  const paisa = priced ? parseMoney(amount) : null
  const body = { id, kind, title, body: detail, amountPaisa: paisa }
  const problems = problemsIn(requestSchema, { ...body, photoIds: placeholders(photos.blobs) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (problems || (priced && !paisa)) return
    post({ id, houseId: house.id, kind: 'request', title: title.trim(), path: `/houses/${house.id}/requests`, body, photos: photos.blobs })
    close()
  }
  const kinds = (Object.keys(REQUEST_KINDS) as RequestKind[]).filter((k) => !(owner && k === 'APPROVAL'))
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Choice label={t('What is it?')} value={kind} onChange={setKind} options={kinds.map((value) => ({ value, label: tw(REQUEST_KINDS[value]) }))} />
      <Field label={t('In a few words')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t(EXAMPLE[kind])} maxLength={120} error={tried ? problems?.title : undefined} />
      <TextArea label={t('More detail (optional)')} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={2000} />
      {kind === 'APPROVAL' && can(house.role, 'viewMoney') && <Field label={t('Extra cost (optional)')} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="45,000" autoComplete="off" error={tried && priced && !paisa ? t('Type an amount, such as 45,000') : tried ? problems?.amountPaisa : undefined} />}
      <PhotoPicker onChange={setPhotos} label={t('Add photos (optional)')} />
      <Button type="submit" busy={photos.busy}>
        {t('Send')}
      </Button>
    </form>
  )
}

function Conversation({ house, id }: { house: House; id: string }) {
  const { data: r, error, refetch } = useRequest(house.id, id)
  if (error && !r) return <LoadError error={error} retry={refetch} />
  if (!r) return <Skeleton className="h-60" />
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-bold text-ink-2">
          {list([tw(REQUEST_KINDS[r.kind]), r.mine ? t('You') : r.author, timeAgo(r.createdAt)])}
        </p>
        <h3 className="mt-1 text-2xl leading-tight font-extrabold break-words" dir="auto">{r.title}</h3>
        {r.body && <p className="mt-2 break-words whitespace-pre-line" dir="auto">{r.body}</p>}
        {r.amountPaisa !== null && <p className="figure mt-3 text-4xl">{money(r.amountPaisa)}</p>}
        <PhotoRow houseId={house.id} ids={r.photos} alt={r.title} />
      </div>
      <Decide house={house} request={r} />
      {r.messages.length > 0 && (
        <ol className="flex flex-col gap-2" aria-label={t('Replies')}>
          {r.messages.map((m) => (
            <li key={m.id} className={cn('max-w-[85%] rounded-3xl px-4 py-3', m.mine ? 'self-end bg-accent text-white' : 'self-start bg-surface ring-1 ring-line')}>
              <p className="text-sm font-bold">
                {list([m.mine ? t('You') : m.author, timeAgo(m.createdAt)])}
              </p>
              <p className="break-words whitespace-pre-line" dir="auto">{m.body}</p>
            </li>
          ))}
        </ol>
      )}
      <Waiting requestId={id} />
      <Reply houseId={house.id} requestId={id} />
    </div>
  )
}

function Decide({ house, request: r }: { house: House; request: RequestDetail }) {
  const send = useSend()
  const close = (approve?: boolean) => send.mutate({ path: `/houses/${house.id}/requests/${r.id}/close`, body: { approve } })
  const owner = can(house.role, 'decide')
  if (r.status !== 'OPEN')
    return (
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-3 rounded-3xl bg-sunken px-4 py-3">
          <Badge status={r.status} /> {t(r.status === 'DONE' ? '{name} closed this' : '{name} decided this', { name: r.decidedBy ?? '' })}
        </p>
        {r.status === 'APPROVED' && r.amountPaisa !== null && (
          <Link to={`/h/${house.id}/money`} className={pill('plain')}>
            {t('See it in Money')}
          </Link>
        )}
      </div>
    )
  if (r.kind === 'APPROVAL' ? !owner : !owner && !r.mine) return r.kind === 'APPROVAL' ? <p className="rounded-3xl bg-sunken px-4 py-3 text-ink-2">{t('Waiting for the owner to decide.')}</p> : null
  return (
    <div>
      {r.kind === 'APPROVAL' ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="plain" busy={send.isPending} onClick={() => close(false)}>
            {t('No')}
          </Button>
          <Button busy={send.isPending} onClick={() => close(true)}>
            {t('Yes')}
          </Button>
        </div>
      ) : (
        <Button variant="plain" className="w-full" busy={send.isPending} onClick={() => close()}>
          {r.kind === 'PROBLEM' ? t('This is fixed') : t('This is answered')}
        </Button>
      )}
      <SendProblem error={send.error} />
    </div>
  )
}

/** Replies still on this phone, shown in place so the conversation reads right. */
function Waiting({ requestId }: { requestId: string }) {
  const mine = useOutbox().filter((e) => e.kind === 'reply' && e.path.includes(requestId))
  return mine.map((e) => (
    <div key={e.id} className="max-w-[85%] self-end rounded-3xl bg-accent-soft px-4 py-3">
      <p className="text-sm font-bold text-ink-2">{e.problem ?? t('Waiting to send')}</p>
      <p className="break-words whitespace-pre-line" dir="auto">
        {e.title}
      </p>
    </div>
  ))
}

function Reply({ houseId, requestId }: { houseId: string; requestId: string }) {
  const [text, setText] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    const id = crypto.randomUUID()
    post({ id, houseId, kind: 'reply', title: body, path: `/houses/${houseId}/requests/${requestId}/messages`, body: { id, body } })
    setText('')
  }
  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      <Field label={t('Reply')} className="min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} autoComplete="off" />
      <Button type="submit" aria-label={t('Send reply')} className="size-13 shrink-0 px-0!">
        <Send size={18} aria-hidden className="rtl:-scale-x-100" />
      </Button>
    </form>
  )
}
