import { REQUEST_KINDS, can, formatMoney, parseMoney, type House, type RequestDetail, type RequestKind, type RequestSummary } from '@sitecord/shared'
import { ChevronRight, MessageCircle, Send } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { timeAgo } from '../lib/format.ts'
import { useNotifications, useRequest, useRequests, useSend } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Button, Field, LoadError, Skeleton, cn } from '../ui/basics.tsx'
import { Choice } from '../ui/controls.tsx'
import { Card, SendProblem, TextArea, Title, useNewId, usePanel } from '../ui/page.tsx'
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
  useEffect(() => showScene('alerts', alerts ? { notes: alerts.items.slice(0, 4).map(({ title, body }) => ({ title, body })) } : {}), [alerts])
  const active = data?.filter((r) => r.status === 'OPEN') ?? []
  const closed = data?.filter((r) => r.status !== 'OPEN') ?? []
  return (
    <Column tight>
      <Title>Requests</Title>
      <Button className="rise mt-6 w-full" onClick={() => setAdding('1')}>
        <MessageCircle size={19} aria-hidden /> Ask something
      </Button>
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-60" />
      ) : (
        <>
          <Card title="Open" list>
            {active.length ? <List items={active} open={setOpen} /> : <p className="px-3 pb-3 text-ink-2">Nothing is waiting.</p>}
          </Card>
          {closed.length > 0 && (
            <Card title="Closed" list>
              <List items={closed} open={setOpen} />
            </Card>
          )}
        </>
      )}
      <Panel open={!!adding} onClose={() => setAdding(null)} title="Ask something">
        <AskForm house={h} close={() => setAdding(null)} />
      </Panel>
      <Panel open={!!open} onClose={() => setOpen(null)} title="Request">
        {open && <Conversation house={h} id={open} />}
      </Panel>
    </Column>
  )
}

const List = ({ items, open }: { items: RequestSummary[]; open: (id: string) => void }) => (
  <ul>
    {items.map((r) => (
      <li key={r.id}>
        <button type="button" onClick={() => open(r.id)} className="flex min-h-14 w-full items-center gap-3 rounded-3xl px-3 py-2 text-left transition hover:bg-sunken">
          <span className="min-w-0 flex-1 leading-snug">
            <span className={cn('block text-sm font-bold', r.kind === 'PROBLEM' && r.status === 'OPEN' ? 'text-danger' : 'text-ink-2')}>{REQUEST_KINDS[r.kind]}</span>
            <span className="block font-bold break-words">{r.title}</span>
            <span className="block text-sm text-ink-2">
              {r.mine ? 'You' : r.author}, {timeAgo(r.createdAt)}
              {r.replies > 0 && `, ${r.replies} ${r.replies === 1 ? 'reply' : 'replies'}`}
            </span>
          </span>
          {STATUS[r.status] && <Badge status={r.status} />}
          <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3" />
        </button>
      </li>
    ))}
  </ul>
)
const Badge = ({ status }: { status: RequestSummary['status'] }) => (
  <span className={cn('shrink-0 rounded-full px-3 py-1 text-sm font-extrabold', status === 'APPROVED' ? 'bg-accent-soft text-accent-text' : status === 'DECLINED' ? 'bg-danger-soft text-danger' : 'bg-sunken text-ink-2')}>{STATUS[status]}</span>
)

function AskForm({ house, close }: { house: House; close: () => void }) {
  const id = useNewId()
  const send = useSend()
  const owner = can(house.role, 'decide')
  const [kind, setKind] = useState<RequestKind>('QUESTION')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [amount, setAmount] = useState('')
  const [photos, setPhotos] = useState(NO_PHOTOS)
  const [amountProblem, setAmountProblem] = useState<string>()
  const priced = kind === 'APPROVAL' && can(house.role, 'viewMoney')
  const errors = send.error?.fields ?? {}
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const paisa = priced && amount.trim() ? parseMoney(amount) : null
    if (priced && amount.trim() && !paisa) return setAmountProblem('Type an amount, such as 45,000')
    setAmountProblem(undefined)
    send.mutate({ path: `/houses/${house.id}/requests`, body: { id, kind, title, body, amountPaisa: paisa, photoIds: photos.ids } }, { onSuccess: close })
  }
  const kinds = (Object.keys(REQUEST_KINDS) as RequestKind[]).filter((k) => !(owner && k === 'APPROVAL'))
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Choice label="What is it?" value={kind} onChange={setKind} options={kinds.map((value) => ({ value, label: REQUEST_KINDS[value] }))} />
      <Field label="In a few words" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'PROBLEM' ? 'Crack above the front door' : kind === 'APPROVAL' ? 'Move the kitchen window' : 'Which tiles for the porch?'} maxLength={120} error={errors.title} />
      <TextArea label="More detail (optional)" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} />
      {priced && <Field label="Extra cost (optional)" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="45,000" autoComplete="off" error={amountProblem ?? errors.amountPaisa} />}
      <PhotoPicker houseId={house.id} onChange={setPhotos} label="Add photos (optional)" />
      <SendProblem error={send.error} />
      <Button type="submit" busy={send.isPending || photos.sending}>
        {photos.sending ? 'Sending photos' : 'Send'}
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
          {REQUEST_KINDS[r.kind]} from {r.mine ? 'you' : r.author}, {timeAgo(r.createdAt)}
        </p>
        <h3 className="mt-1 text-2xl leading-tight font-extrabold break-words">{r.title}</h3>
        {r.body && <p className="mt-2 break-words whitespace-pre-line">{r.body}</p>}
        {r.amountPaisa !== null && <p className="figure mt-3 text-4xl">{formatMoney(r.amountPaisa)}</p>}
        <PhotoRow houseId={house.id} ids={r.photos} alt={r.title} />
      </div>
      <Decide house={house} request={r} />
      {r.messages.length > 0 && (
        <ol className="flex flex-col gap-2" aria-label="Replies">
          {r.messages.map((m) => (
            <li key={m.id} className={cn('max-w-[85%] rounded-3xl px-4 py-3', m.mine ? 'self-end bg-accent text-white' : 'self-start bg-surface ring-1 ring-line')}>
              <p className="text-sm font-bold">
                {m.mine ? 'You' : m.author}, {timeAgo(m.createdAt)}
              </p>
              <p className="break-words whitespace-pre-line">{m.body}</p>
            </li>
          ))}
        </ol>
      )}
      <Reply path={`/houses/${house.id}/requests/${id}/messages`} />
    </div>
  )
}

function Decide({ house, request: r }: { house: House; request: RequestDetail }) {
  const send = useSend()
  const close = (approve?: boolean) => send.mutate({ path: `/houses/${house.id}/requests/${r.id}/close`, body: { approve } })
  const owner = can(house.role, 'decide')
  if (r.status !== 'OPEN')
    return (
      <p className="flex items-center gap-3 rounded-3xl bg-sunken px-4 py-3">
        <Badge status={r.status} /> {r.decidedBy} {r.status === 'DONE' ? 'closed this' : 'decided this'}
      </p>
    )
  if (r.kind === 'APPROVAL' ? !owner : !owner && !r.mine) return r.kind === 'APPROVAL' ? <p className="rounded-3xl bg-sunken px-4 py-3 text-ink-2">Waiting for the owner to decide.</p> : null
  return (
    <div>
      {r.kind === 'APPROVAL' ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="plain" busy={send.isPending} onClick={() => close(false)}>
            No
          </Button>
          <Button busy={send.isPending} onClick={() => close(true)}>
            Yes
          </Button>
        </div>
      ) : (
        <Button variant="plain" className="w-full" busy={send.isPending} onClick={() => close()}>
          {r.kind === 'PROBLEM' ? 'This is fixed' : 'This is answered'}
        </Button>
      )}
      <SendProblem error={send.error} />
    </div>
  )
}

function Reply({ path }: { path: string }) {
  const send = useSend()
  const [id, setId] = useState(() => crypto.randomUUID())
  const [body, setBody] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (body.trim())
      send.mutate(
        { path, body: { id, body } },
        {
          onSuccess: () => {
            setBody('')
            setId(crypto.randomUUID())
          },
        },
      )
  }
  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      <Field label="Reply" className="min-w-0 flex-1" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} autoComplete="off" error={send.error?.message} />
      <Button type="submit" aria-label="Send reply" className={cn('size-13 shrink-0 px-0!', send.error && 'mb-6.5')} busy={send.isPending}>
        <Send size={18} aria-hidden />
      </Button>
    </form>
  )
}
