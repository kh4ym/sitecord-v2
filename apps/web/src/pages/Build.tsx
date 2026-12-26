import { can, stageKeys, stagesFor, type House, type Task } from '@sitecord/shared'
import { Camera, Check, ChevronDown, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { timeAgo } from '../lib/format.ts'
import { useSend, useWork } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Avatar, Button, Field, LoadError, Skeleton, cn } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { Card, SendProblem, TextArea, Title, useNewId, usePanel } from '../ui/page.tsx'
import { Panel } from '../ui/Panel.tsx'
import { NO_PHOTOS, PhotoPicker, PhotoRow } from '../ui/Photos.tsx'
import { showHouse } from './Houses.tsx'

/** Finished by someone, and waiting for an inspector to look. */
const awaitsCheck = (t: Task) => t.needsCheck && t.done && t.passed === null && t.doneBy !== null

export function Build() {
  const h = useCurrentHouse()
  const { data, error, refetch } = useWork(h.id)
  const [adding, setAdding] = usePanel('new')
  useEffect(() => showScene('open', { ...showHouse(h), lifted: true }), [h])
  const works = can(h.role, 'doWork')
  return (
    <Column tight>
      <Title>Build</Title>
      {works && (
        <Button className="rise mt-6 w-full" onClick={() => setAdding('1')}>
          <Camera size={19} aria-hidden /> Add an update
        </Button>
      )}
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-72" />
      ) : (
        <>
          <Steps house={h} tasks={data.tasks} />
          <Card title="Updates">
            {data.updates.length === 0 && <p className="text-ink-2">{works ? 'Nothing yet. Add the first photo from the site.' : 'Nothing yet. Updates from the site appear here.'}</p>}
            <ol className="divide-y divide-line">
              {data.updates.map((u) => (
                <li key={u.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3">
                    <Avatar name={u.author} />
                    <p className="min-w-0 leading-snug">
                      <span className="block truncate font-bold">{u.author}</span>
                      <span className="block text-sm text-ink-2">
                        {timeAgo(u.createdAt)}
                        {!!u.workers && `, ${u.workers} workers`}
                      </span>
                    </p>
                  </div>
                  {u.body && <p className="mt-2 break-words whitespace-pre-line">{u.body}</p>}
                  {u.finished.length > 0 && <p className="mt-2 text-sm font-bold text-accent-text">Finished: {u.finished.join(', ')}</p>}
                  <PhotoRow houseId={h.id} ids={u.photos} alt={u.body || 'Site update'} />
                </li>
              ))}
            </ol>
          </Card>
        </>
      )}
      <Panel open={!!adding && works} onClose={() => setAdding(null)} title="Add an update">
        <UpdateForm house={h} tasks={data?.tasks ?? []} close={() => setAdding(null)} />
      </Panel>
    </Column>
  )
}

function UpdateForm({ house, tasks, close }: { house: House; tasks: Task[]; close: () => void }) {
  const id = useNewId()
  const send = useSend()
  const [photos, setPhotos] = useState(NO_PHOTOS)
  const [body, setBody] = useState('')
  const [workers, setWorkers] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  // Only what could plausibly be finished today: the stage being built, and the next once it is nearly done.
  const [now, next] = stageKeys(house.floors).slice(house.stageIndex, house.stageIndex + 2)
  const left = (stage?: string) => tasks.filter((t) => !t.done && t.stage === stage)
  const open = left(now).length > 1 ? left(now) : [...left(now), ...left(next)]
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send.mutate({ path: `/houses/${house.id}/updates`, body: { id, body, workers: workers ? Number(workers) : null, photoIds: photos.ids, taskIds: picked } }, { onSuccess: close })
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <PhotoPicker houseId={house.id} onChange={setPhotos} />
      <TextArea label="What happened today?" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} error={send.error?.fields.body} />
      {open.length > 0 && (
        <fieldset>
          <legend className="mb-2 ml-4 text-sm font-bold">Anything finished?</legend>
          <div className="flex flex-wrap gap-2">
            {open.map((t) => (
              <label key={t.id} className="flex min-h-11 cursor-pointer items-center rounded-full bg-surface px-4 font-bold ring-1 ring-line transition hover:ring-field has-checked:bg-solid has-checked:text-on-solid has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent-text">
                <input type="checkbox" className="sr-only" checked={picked.includes(t.id)} onChange={() => setPicked(picked.includes(t.id) ? picked.filter((x) => x !== t.id) : [...picked, t.id])} />
                {t.title}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Field label="Workers on site (optional)" inputMode="numeric" value={workers} onChange={(e) => setWorkers(e.target.value.replace(/\D/g, '').slice(0, 3))} error={send.error?.fields.workers} />
      <SendProblem error={send.error} />
      <Button type="submit" busy={send.isPending || photos.sending}>
        {photos.sending ? 'Sending photos' : 'Post update'}
      </Button>
    </form>
  )
}

function Steps({ house, tasks }: { house: House; tasks: Task[] }) {
  const names = stagesFor(house.floors)
  const [open, setOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  // Until someone chooses, show the stage being built, or whichever is waiting for this inspector.
  const waiting = can(house.role, 'check') ? tasks.find(awaitsCheck)?.stage : undefined
  const shown = open ?? waiting ?? stageKeys(house.floors)[house.stageIndex]
  return (
    <Card
      title="Steps"
      list
      aside={
        can(house.role, 'manageHouse') && (
          <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)} className="-my-2 min-h-11 rounded-full px-4 text-sm font-bold text-ink-2 hover:bg-sunken">
            {editing ? 'Done' : 'Edit steps'}
          </button>
        )
      }
    >
      <ol>
        {stageKeys(house.floors).map((key, i) => {
          const mine = tasks.filter((t) => t.stage === key)
          const done = mine.filter((t) => t.done).length
          const complete = done === mine.length
          const isOpen = shown === key
          return (
            <li key={key}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : key)} className="flex min-h-12 w-full items-center gap-3 rounded-full px-3 text-left transition hover:bg-sunken">
                <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-full', complete ? 'bg-solid text-on-solid' : i === house.stageIndex ? 'bg-accent' : 'ring-1 ring-field')}>
                  {complete && <Check size={14} strokeWidth={3.5} />}
                </span>
                <span className={cn('flex-1', i === house.stageIndex && !complete ? 'font-extrabold' : 'font-bold')}>{names[i]}</span>
                <span className="text-sm text-ink-2">{complete ? 'Done' : `${done} of ${mine.length}`}</span>
                <ChevronDown size={18} aria-hidden className={cn('text-ink-3 transition duration-500', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <ul className="rise pb-3">
                  {mine.map((t) => (
                    <Step key={t.id} house={house} task={t} editing={editing} />
                  ))}
                  {editing && <AddStep house={house} stage={key} />}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

function Step({ house, task: t, editing }: { house: House; task: Task; editing: boolean }) {
  const send = useSend()
  const [checking, setChecking] = useState(false)
  const works = can(house.role, 'doWork')
  const path = `/houses/${house.id}/tasks/${t.id}`
  // The tick moves at once and is corrected if the server disagrees.
  const done = send.isPending && send.variables.method === 'PATCH' ? !t.done : t.done
  const note = t.passed ? `Checked by ${t.checkedBy}` : t.passed === false && !t.done ? `Fix: ${t.checkNote}` : awaitsCheck(t) ? 'Waiting for an inspector' : null
  const box = (
    <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-lg transition', done ? 'bg-accent text-white' : 'bg-surface ring-1 ring-field')}>
      {done && <Check size={15} strokeWidth={3.5} />}
    </span>
  )
  const words = (
    <span className="min-w-0 flex-1 py-2 leading-snug">
      <span className={cn('block', done && 'text-ink-2')}>{t.title}</span>
      {note && (
        <span className={cn('flex items-center gap-1.5 text-sm font-bold', t.passed === false ? 'text-danger' : t.passed ? 'text-accent-text' : 'text-ink-2')}>
          {t.passed && <ShieldCheck size={15} aria-hidden />}
          {note}
        </span>
      )}
    </span>
  )
  return (
    <li className="pl-3">
      <div className="flex items-center gap-1">
        {works ? (
          <button type="button" role="checkbox" aria-checked={done} disabled={!!t.passed || send.isPending} onClick={() => send.mutate({ path, method: 'PATCH', body: { done: !t.done } })} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-3xl px-3 text-left transition enabled:hover:bg-sunken">
            {box}
            {words}
          </button>
        ) : (
          <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3">
            {box}
            {words}
            <span className="sr-only">{done ? 'Done' : 'Not done'}</span>
          </div>
        )}
        {can(house.role, 'check') && t.done && t.passed === null && !checking && (
          <Button variant={awaitsCheck(t) ? 'dark' : 'plain'} className="min-h-11 shrink-0 px-5!" onClick={() => setChecking(true)}>
            Check
          </Button>
        )}
        {editing && (
          <button type="button" aria-label={`Remove ${t.title}`} disabled={send.isPending} onClick={() => send.mutate({ path, method: 'DELETE' })} className="grid size-11 shrink-0 place-items-center rounded-full text-danger hover:bg-danger-soft">
            <Trash2 size={18} aria-hidden />
          </button>
        )}
      </div>
      {checking && <CheckForm path={path} close={() => setChecking(false)} />}
      {send.error && (
        <div className="py-2 pr-3">
          <Problem>{send.error.message}</Problem>
        </div>
      )}
    </li>
  )
}

function CheckForm({ path, close }: { path: string; close: () => void }) {
  const send = useSend()
  const [note, setNote] = useState('')
  const answer = (passed: boolean) => send.mutate({ path: `${path}/check`, body: { passed, note } }, { onSuccess: close })
  return (
    <div className="rise flex flex-col gap-3 p-3">
      <TextArea label="Note (needed if something must be fixed)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} error={send.error?.fields.note} />
      <SendProblem error={send.error} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="plain" busy={send.isPending} onClick={() => answer(false)} className="px-3!">
          Needs fixing
        </Button>
        <Button busy={send.isPending} onClick={() => answer(true)} className="px-3!">
          Passed
        </Button>
      </div>
    </div>
  )
}

function AddStep({ house, stage }: { house: House; stage: string }) {
  const send = useSend()
  const [title, setTitle] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send.mutate({ path: `/houses/${house.id}/tasks`, body: { id: crypto.randomUUID(), stage, title } }, { onSuccess: () => setTitle('') })
  }
  return (
    <li className="p-3">
      <form onSubmit={submit} noValidate className="flex items-end gap-2">
        <Field label="Add a step" className="min-w-0 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} error={send.error?.fields.title ?? send.error?.message} />
        <Button type="submit" variant="dark" aria-label="Add this step" busy={send.isPending} className={cn('size-13 shrink-0 px-0!', send.error && 'mb-6.5')}>
          <Plus size={20} aria-hidden />
        </Button>
      </form>
    </li>
  )
}
