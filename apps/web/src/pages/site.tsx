// Pieces of the site's story that the Build and Progress pages share.
import { can, type House, type Task, type Update } from '@sitecord/shared'
import { Link } from 'react-router'
import { momentOf, timeAgo } from '../lib/format.ts'
import { list, t } from '../lib/lang.ts'
import { useHouseJoins, useSend, useUpdateHouse } from '../lib/queries.ts'
import { Avatar, Button, pill } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { Card, SendProblem } from '../ui/page.tsx'
import { PhotoRow } from '../ui/Photos.tsx'

/** Finished by someone, and waiting for an inspector to look. */
export const awaitsCheck = (x: Task) => x.needsCheck && x.done && x.passed === null && x.doneBy !== null

export const hasInspector = (h: House) => h.members.some((m) => m.role === 'INSPECTOR')

/** Tells the owner when finished work has nobody to check it, until they find someone or choose not to. */
export function NoInspector({ house: h }: { house: House }) {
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

export function UpdateList({ house, updates, onEdit }: { house: House; updates: Update[]; onEdit?: (u: Update) => void }) {
  return (
    <ol className="divide-y divide-line">
      {updates.map((u) => (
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
          <PhotoRow houseId={house.id} ids={u.photos} alt={u.body || t('Site update')} />
          {u.changeable && (
            <button type="button" onClick={() => onEdit?.(u)} className="-ms-3 mt-1 min-h-11 rounded-full px-3 text-sm font-bold text-ink-2 hover:bg-sunken">
              {t('Change or remove')}
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}

/** Asks once more before a step leaves the list. */
export function ConfirmRemove({ path, close }: { path: string; close: () => void }) {
  const send = useSend()
  return (
    <div className="rise px-3 pb-3">
      <p className="mb-2 text-ink-2">{t('Remove this step from the list?')}</p>
      <div className="flex gap-2">
        <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={close}>
          {t('Keep it')}
        </Button>
        <Button variant="dark" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => send.mutate({ path, method: 'DELETE' })}>
          {t('Remove')}
        </Button>
      </div>
      {send.error && (
        <div className="mt-2">
          <Problem>{send.error.message}</Problem>
        </div>
      )}
    </div>
  )
}
