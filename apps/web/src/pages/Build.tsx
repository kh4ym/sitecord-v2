import { list, t, tw } from '../lib/lang.ts'
import { can, latinDigits, stageKeys, stagesFor, updateEditSchema, updateSchema, type House, type Task, type Update } from '@sitecord/shared'
import { Camera, Check, ChevronDown, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { problemsIn, placeholders } from '../lib/check.ts'
import { post } from '../lib/outbox.ts'
import { Pending } from '../ui/Pending.tsx'
import { momentOf, timeAgo } from '../lib/format.ts'
import { useHouseJoins, useSend, useUpdateHouse, useWork } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { showScene } from '../stage/store.ts'
import { Avatar, Button, Field, LoadError, Skeleton, cn, pill } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { Card, SendProblem, TextArea, Title, useNewId, usePanel } from '../ui/page.tsx'
import { Panel } from '../ui/Panel.tsx'
import { NO_PHOTOS, PhotoPicker, PhotoRow } from '../ui/Photos.tsx'
import { showHouse } from './Houses.tsx'

/** Finished by someone, and waiting for an inspector to look. */
const awaitsCheck = (x: Task) => x.needsCheck && x.done && x.passed === null && x.doneBy !== null

const hasInspector = (h: House) => h.members.some((m) => m.role === 'INSPECTOR')

export function Build() {
  const h = useCurrentHouse()
  const { data, error, refetch } = useWork(h.id)
  const [adding, setAdding] = usePanel('new')
  const [editing, setEditing] = useState<Update | null>(null)
  useEffect(() => showScene('open', { ...showHouse(h), lifted: true }), [h])
  const works = can(h.role, 'doWork')
  return (
    <Column tight>
      <Title>{t('Build')}</Title>
      {works && (
        <Button className="rise mt-6 w-full" onClick={() => setAdding('1')}>
          <Camera size={19} aria-hidden /> {t('Add an update')}
        </Button>
      )}
      <Pending houseId={h.id} kinds={['update']} />
      {error && !data ? (
        <div className="mt-4">
          <LoadError error={error} retry={refetch} />
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-72" />
      ) : (
        <>
          {data.tasks.some(awaitsCheck) && <NoInspector house={h} />}
          <Steps house={h} tasks={data.tasks} />
          <Card title={t('Updates')}>
            {data.updates.length === 0 && <p className="text-ink-2">{works ? t('Nothing yet. Add the first photo from the site.') : t('Nothing yet. Updates from the site appear here.')}</p>}
            <ol className="divide-y divide-line">
              {data.updates.map((u) => (
                <li key={u.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3">
                    <Avatar name={u.author} />
                    <p className="min-w-0 leading-snug">
                      <span className="block truncate font-bold">{u.author}</span>
                      <span className="block text-sm text-ink-2">
                        {list([timeAgo(u.createdAt), !!u.workers && t('{n} workers', { n: u.workers }), u.writtenAt && t('written {when}, sent later', { when: momentOf(u.writtenAt) }), u.edited && t('edited')])}
                      </span>
                    </p>
                  </div>
                  {u.body && <p className="mt-2 break-words whitespace-pre-line" dir="auto">{u.body}</p>}
                  {u.finished.length > 0 && <p className="mt-2 text-sm font-bold text-accent-text">{t('Finished: {$steps}', { steps: u.finished })}</p>}
                  <PhotoRow houseId={h.id} ids={u.photos} alt={u.body || t('Site update')} />
                  {u.changeable && (
                    <button type="button" onClick={() => setEditing(u)} className="-ms-3 mt-1 min-h-11 rounded-full px-3 text-sm font-bold text-ink-2 hover:bg-sunken">
                      {t('Change or remove')}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        </>
      )}
      <Panel open={!!adding && works} onClose={() => setAdding(null)} title={t('Add an update')}>
        <UpdateForm house={h} tasks={data?.tasks ?? []} close={() => setAdding(null)} />
      </Panel>
      <Panel open={!!editing} onClose={() => setEditing(null)} title={t('Correct this update')}>
        {editing && <EditUpdate house={h} update={editing} close={() => setEditing(null)} />}
      </Panel>
    </Column>
  )
}

/** Tells the owner when finished work has nobody to check it, until they find someone or choose not to. */
function NoInspector({ house: h }: { house: House }) {
  const owner = can(h.role, 'manageHouse')
  const { data: joins } = useHouseJoins(h.id, owner)
  const update = useUpdateHouse(h.id)
  if (!owner || h.forClient || h.skipInspector || hasInspector(h) || !joins || joins.some((j) => j.role === 'INSPECTOR')) return null
  return (
    <Card title={t('Nobody is here to check the work')}>
      <p className="text-ink-2">{t('Some finished steps get covered up, such as footings and pipes. An independent inspector should see them first.')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={`/h/${h.id}/people?inspectors=1`} className={pill('primary', 'min-h-11 flex-1 px-4!')}>
          {t('Find an inspector')}
        </Link>
        <Button variant="plain" className="min-h-11 flex-1 px-4!" busy={update.isPending} onClick={() => update.mutate({ skipInspector: true })}>
          {t('Build without one')}
        </Button>
      </div>
      <SendProblem error={update.error} />
    </Card>
  )
}

function EditUpdate({ house, update: u, close }: { house: House; update: Update; close: () => void }) {
  const send = useSend()
  const [note, setNote] = useState(u.body)
  const [workers, setWorkers] = useState(String(u.workers ?? ''))
  const [sure, setSure] = useState(false)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const path = `/houses/${house.id}/updates/${u.id}`
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const body = { body: note, workers: workers ? Number(workers) : null }
    const found = problemsIn(updateEditSchema, body)
    setProblems(found ?? {})
    if (!found) send.mutate({ path, method: 'PATCH', body }, { onSuccess: close })
  }
  const errors = { ...send.error?.fields, ...problems }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <TextArea label={t('What happened today?')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} error={errors.body} />
      <WorkersField value={workers} onChange={setWorkers} error={errors.workers} />
      <p className="px-1 text-ink-2">{t('You can change an update for a day after posting it.')}</p>
      <SendProblem error={send.error} />
      <Button type="submit" busy={send.isPending}>
        {t('Save changes')}
      </Button>
      {sure ? (
        <div className="rise">
          <p className="mb-2 px-1 text-ink-2">{t('Remove this update and its photos? Steps it finished stay ticked.')}</p>
          <div className="flex gap-2">
            <Button variant="plain" className="flex-1 px-3!" onClick={() => setSure(false)}>
              {t('Keep it')}
            </Button>
            <Button variant="dark" className="flex-1 px-3!" busy={send.isPending} onClick={() => send.mutate({ path, method: 'DELETE' }, { onSuccess: close })}>
              {t('Remove')}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="quiet" onClick={() => setSure(true)}>
          {t('Remove this update')}
        </Button>
      )}
    </form>
  )
}

const WorkersField = ({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) => (
  <Field label={t('Workers on site (optional)')} inputMode="numeric" value={value} onChange={(e) => onChange(latinDigits(e.target.value).replace(/\D/g, '').slice(0, 3))} error={error} />
)

function UpdateForm({ house, tasks, close }: { house: House; tasks: Task[]; close: () => void }) {
  const id = useNewId()
  const [photos, setPhotos] = useState(NO_PHOTOS)
  const [note, setNote] = useState('')
  const [workers, setWorkers] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [tried, setTried] = useState(false)
  // Only what could plausibly be finished today: the stage being built, and the next once it is nearly done.
  const [now, next] = stageKeys(house.floors).slice(house.stageIndex, house.stageIndex + 2)
  const left = (stage?: string) => tasks.filter((x) => !x.done && x.stage === stage)
  const open = left(now).length > 1 ? left(now) : [...left(now), ...left(next)]
  const body = { id, body: note, workers: workers ? Number(workers) : null, taskIds: picked }
  const problems = problemsIn(updateSchema, { ...body, photoIds: placeholders(photos.blobs) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (problems) return
    const finished = tasks.filter((x) => picked.includes(x.id)).map((x) => tw(x.title))
    post({ id, houseId: house.id, kind: 'update', title: note.trim() || list(finished) || t('New photos'), path: `/houses/${house.id}/updates`, body: { ...body, writtenAt: new Date().toISOString() }, photos: photos.blobs })
    close()
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <PhotoPicker onChange={setPhotos} />
      <TextArea label={t('What happened today?')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} error={tried ? problems?.body : undefined} />
      {open.length > 0 && (
        <fieldset>
          <legend className="mb-2 ms-4 text-sm font-bold">{t('Anything finished?')}</legend>
          <div className="flex flex-wrap gap-2">
            {open.map((x) => (
              <label key={x.id} className="flex min-h-11 cursor-pointer items-center rounded-full bg-surface px-4 font-bold ring-1 ring-line transition hover:ring-field has-checked:bg-solid has-checked:text-on-solid has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent-text">
                <input type="checkbox" className="sr-only" checked={picked.includes(x.id)} onChange={() => setPicked(picked.includes(x.id) ? picked.filter((y) => y !== x.id) : [...picked, x.id])} />
                {tw(x.title)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <WorkersField value={workers} onChange={setWorkers} error={tried ? problems?.workers : undefined} />
      <Button type="submit" busy={photos.busy}>
        {t('Post update')}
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
      title={t('Steps')}
      list
      aside={
        can(house.role, 'manageHouse') && (
          <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)} className="-my-2 min-h-11 rounded-full px-4 text-sm font-bold text-ink-2 hover:bg-sunken">
            {editing ? t('Done') : t('Edit steps')}
          </button>
        )
      }
    >
      <ol>
        {stageKeys(house.floors).map((key, i) => {
          const mine = tasks.filter((x) => x.stage === key)
          const done = mine.filter((x) => x.done).length
          const complete = done === mine.length
          const isOpen = shown === key
          return (
            <li key={key}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : key)} className="flex min-h-12 w-full items-center gap-3 rounded-full px-3 text-start transition hover:bg-sunken">
                <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-full', complete ? 'bg-solid text-on-solid' : i === house.stageIndex ? 'bg-accent' : 'ring-1 ring-field')}>
                  {complete && <Check size={14} strokeWidth={3.5} />}
                </span>
                <span className={cn('flex-1', i === house.stageIndex && !complete ? 'font-extrabold' : 'font-bold')}>{tw(names[i]!)}</span>
                <span className="text-sm text-ink-2">{complete ? t('Done') : t('{n} of {total}', { n: done, total: mine.length })}</span>
                <ChevronDown size={18} aria-hidden className={cn('text-ink-3 transition duration-500', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <ul className="rise pb-3">
                  {mine.map((x) => (
                    <Step key={x.id} house={house} task={x} editing={editing} />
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

function Step({ house, task, editing }: { house: House; task: Task; editing: boolean }) {
  const send = useSend()
  const [checking, setChecking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const works = can(house.role, 'doWork')
  const path = `/houses/${house.id}/tasks/${task.id}`
  // The tick moves at once and is corrected if the server disagrees.
  const done = send.isPending && send.variables.method === 'PATCH' ? !task.done : task.done
  const note = task.passed ? t('Checked by {name}', { name: task.checkedBy ?? '' }) : task.passed === false && !task.done ? t('Fix: {note}', { note: task.checkNote ?? '' }) : !awaitsCheck(task) ? null : hasInspector(house) ? t('Waiting for an inspector') : house.skipInspector ? null : t('No inspector yet')
  const box = (
    <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-lg transition', done ? 'bg-accent text-white' : 'bg-surface ring-1 ring-field')}>
      {done && <Check size={15} strokeWidth={3.5} />}
    </span>
  )
  const words = (
    <span className="min-w-0 flex-1 py-2 leading-snug">
      <span className={cn('block', done && 'text-ink-2')} dir="auto">{tw(task.title)}</span>
      {note && (
        <span className={cn('flex items-center gap-1.5 text-sm font-bold', task.passed === false ? 'text-danger' : task.passed ? 'text-accent-text' : 'text-ink-2')}>
          {task.passed && <ShieldCheck size={15} aria-hidden />}
          {note}
        </span>
      )}
    </span>
  )
  return (
    <li className="ps-3">
      <div className="flex items-center gap-1">
        {works ? (
          <button type="button" role="checkbox" aria-checked={done} disabled={!!task.passed || send.isPending} onClick={() => send.mutate({ path, method: 'PATCH', body: { done: !task.done } })} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-3xl px-3 text-start transition enabled:hover:bg-sunken">
            {box}
            {words}
          </button>
        ) : (
          <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3">
            {box}
            {words}
            <span className="sr-only">{done ? t('Done') : t('Not done')}</span>
          </div>
        )}
        {can(house.role, 'check') && task.done && task.passed === null && !checking && (
          <Button variant={awaitsCheck(task) ? 'dark' : 'plain'} className="min-h-11 shrink-0 px-5!" onClick={() => setChecking(true)}>
            {t('Check')}
          </Button>
        )}
        {editing && !removing && (
          <button type="button" aria-label={t('Remove {name}', { name: tw(task.title) })} onClick={() => setRemoving(true)} className="grid size-11 shrink-0 place-items-center rounded-full text-danger hover:bg-danger-soft">
            <Trash2 size={18} aria-hidden />
          </button>
        )}
      </div>
      {editing && removing && (
        <div className="rise px-3 pb-3">
          <p className="mb-2 text-ink-2">{t('Remove this step from the list?')}</p>
          <div className="flex gap-2">
            <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => setRemoving(false)}>
              {t('Keep it')}
            </Button>
            <Button variant="dark" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => send.mutate({ path, method: 'DELETE' })}>
              {t('Remove')}
            </Button>
          </div>
        </div>
      )}
      {checking && <CheckForm path={path} close={() => setChecking(false)} />}
      {send.error && (
        <div className="py-2 pe-3">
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
      <TextArea label={t('Note (needed if something must be fixed)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} error={send.error?.fields.note} />
      <SendProblem error={send.error} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="plain" busy={send.isPending} onClick={() => answer(false)} className="px-3!">
          {t('Needs fixing')}
        </Button>
        <Button busy={send.isPending} onClick={() => answer(true)} className="px-3!">
          {t('Passed')}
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
        <Field label={t('Add a step')} className="min-w-0 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} error={send.error?.fields.title ?? send.error?.message} />
        <Button type="submit" variant="dark" aria-label={t('Add this step')} busy={send.isPending} className={cn('size-13 shrink-0 px-0!', send.error && 'mb-6.5')}>
          <Plus size={20} aria-hidden />
        </Button>
      </form>
    </li>
  )
}
