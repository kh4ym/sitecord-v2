import { t, tw } from '../lib/lang.ts'
import { WORK_LABELS, titleOf, type Join, type StayAs } from '@sitecord/shared'
import { useMyJoins, useSend } from '../lib/queries.ts'
import { Button } from '../ui/basics.tsx'
import { SendProblem } from '../ui/page.tsx'

/** Yes and No for one person joining, from whichever side has to answer. */
export function JoinAnswer({ join, yes, no, stayAs }: { join: Join; yes?: string; no: string; stayAs?: StayAs }) {
  const send = useSend()
  const answer = (accept: boolean) => send.mutate({ path: `/joins/${join.id}/answer`, body: { accept, role: join.role, trade: join.trade, scopes: join.scopes, stayAs } })
  return (
    <div className="mt-3">
      <div className="flex gap-2">
        <Button variant="plain" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => answer(false)}>
          {no}
        </Button>
        {yes && (
          <Button className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => answer(true)}>
            {yes}
          </Button>
        )}
      </div>
      <SendProblem error={send.error} />
    </div>
  )
}

/** Houses this person has been asked to join, or is waiting to hear from. */
export function MyJoins() {
  const { data } = useMyJoins()
  if (!data?.length) return null
  return (
    <ul className="mb-4 flex flex-col gap-4">
      {data.map((j) => (
        <li key={j.id} className="glass rise p-6">
          <p className="text-sm font-bold text-ink-2">{j.awaiting === 'PERSON' ? t('You are invited') : j.role === 'OWNER' ? t('Waiting for them to answer.') : t('Waiting for the owner')}</p>
          <p className="text-lg font-extrabold">
            {t('{house}, as {~role}', { house: j.houseName, role: titleOf(j) })}
          </p>
          {j.scopes && <p>{t('Does: {$work}', { work: j.scopes.map((w) => WORK_LABELS[w]) })}</p>}
          <p className="text-ink-2">{j.awaiting === 'PERSON' ? (j.note ?? tw(j.city)) : t('The house appears here as soon as they say yes.')}</p>
          {j.awaiting === 'PERSON' ? <JoinAnswer join={j} yes={t('Accept')} no={t('No thanks')} /> : <JoinAnswer join={j} no={t('Cancel')} />}
        </li>
      ))}
    </ul>
  )
}
