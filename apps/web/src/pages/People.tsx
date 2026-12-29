import { money, t, tw } from '../lib/lang.ts'
import { INVITED_ROLES, ROLE_HINTS, ROLE_LABELS, STAY_AS, WORK_LABELS, can, titleOf, type House, type Inspector, type Join, type Member, type Role, type StayAs } from '@sitecord/shared'
import { Copy, MessageCircle, Search, UserPlus } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useHouseJoins, useInspectors, useMe, useSend } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { HAT, showScene } from '../stage/store.ts'
import { Avatar, Button, LoadError, Skeleton, pill } from '../ui/basics.tsx'
import { Choice } from '../ui/controls.tsx'
import { Card, SendProblem, TextArea, Title, usePanel } from '../ui/page.tsx'
import { Panel } from '../ui/Panel.tsx'
import { JoinAnswer } from './joins.tsx'
import { WorkPicker, type Chosen } from './WorkPicker.tsx'

export function People() {
  const h = useCurrentHouse()
  const { members } = h
  const owner = can(h.role, 'managePeople')
  const { data: joins } = useHouseJoins(h.id, owner)
  const [inviting, setInviting] = usePanel('invite')
  const [finding, setFinding] = usePanel('inspectors')
  const [picked, setPicked] = useState<number | null>(null)
  useEffect(() => showScene('people', { hats: members.slice(0, 5).map((m) => HAT[m.role]), picked }), [members, picked])
  useEffect(() => () => showScene('people', { picked: null }), [])
  return (
    <Column tight>
      <Title>{t('People')}</Title>
      {owner && (
        <div className="rise mt-6 flex flex-col gap-2">
          <Button onClick={() => setInviting('1')}>
            <UserPlus size={19} aria-hidden /> {t('Invite someone')}
          </Button>
          <Button variant="plain" onClick={() => setFinding('1')}>
            <Search size={18} aria-hidden /> {t('Find an inspector')}
          </Button>
        </div>
      )}
      {joins?.map((j) =>
        j.role === 'OWNER' ? (
          <HandOver key={j.id} house={h} join={j} />
        ) : (
        <Card key={j.id}>
          <p className="font-extrabold">{t(j.awaiting === 'OWNER' ? '{name} wants to join' : 'You asked {name}', { name: j.person })}</p>
          <p className="text-ink-2">{j.awaiting === 'OWNER' ? t('As {~role}. Say yes only if you know them.', { role: titleOf(j) }) : t('Waiting for them to answer.')}</p>
          {j.scopes && <p className="mt-1 font-bold">{t('Does: {$work}', { work: j.scopes.map((w) => WORK_LABELS[w]) })}</p>}
          {j.awaiting === 'OWNER' ? <JoinAnswer join={j} yes={t('Yes, add them')} no={t('No')} /> : <JoinAnswer join={j} no={t('Cancel')} />}
        </Card>
        ),
      )}
      <Card list>
        <ul onPointerLeave={() => setPicked(null)}>
          {members.map((m, i) => (
            <Person key={m.id} house={h} member={m} onPoint={() => setPicked(i < 5 ? i : null)} />
          ))}
        </ul>
      </Card>
      <Panel open={!!inviting && owner} onClose={() => setInviting(null)} title={inviting === 'OWNER' ? t('Hand it to its owner') : t('Invite someone')}>
        <InvitePanel house={h} start={inviting} findInspector={() => setFinding('1')} />
      </Panel>
      <Panel open={!!finding && owner} onClose={() => setFinding(null)} title={t('Find an inspector')}>
        <Directory house={h} close={() => setFinding(null)} />
      </Panel>
    </Column>
  )
}

/** The real owner is asking for the house someone set up for them. */
function HandOver({ house, join: j }: { house: House; join: Join }) {
  const [stayAs, setStayAs] = useState<StayAs>(house.forClient ? 'CONTRACTOR' : 'LOCAL_REP')
  return (
    <Card>
      <p className="font-extrabold">{t('{name} wants to join', { name: j.person })}</p>
      <p className="mb-4 text-ink-2">{t('They will own this house and approve its costs. Say yes only if it is theirs.')}</p>
      <Choice label={t('After that, you stay as')} value={stayAs} onChange={setStayAs} options={STAY_AS.map((value) => ({ value, label: tw(ROLE_LABELS[value]) }))} />
      <JoinAnswer join={j} yes={t('Yes, hand it over')} no={t('No')} stayAs={stayAs} />
    </Card>
  )
}

function Person({ house, member: m, onPoint }: { house: House; member: Member; onPoint: () => void }) {
  const { data: me } = useMe()
  const send = useSend()
  const change = useSend()
  const [changing, setChanging] = useState(false)
  const [sure, setSure] = useState(false)
  const self = me?.id === m.id
  const removable = m.role !== 'OWNER' && (self || can(house.role, 'managePeople'))
  return (
    <li onPointerEnter={onPoint} className="rounded-3xl p-3 transition duration-500 hover:bg-sunken">
      <div className="flex items-center gap-3">
        <Avatar name={m.name} />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block truncate font-bold">
            {m.name}
            {self && ` ${t('(you)')}`}
          </span>
          <span className="flex items-center gap-2 text-ink-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full ring-1 ring-field" style={{ background: HAT[m.role] }} />
            {tw(titleOf(m))}
          </span>
          {m.scopes && <span className="block text-sm text-ink-2">{t('Does: {$work}', { work: m.scopes.map((w) => WORK_LABELS[w]) })}</span>}
        </span>
        {removable && !sure && (
          <button type="button" aria-label={self ? t('Leave this house') : t('Remove {name}', { name: m.name })} onClick={() => setSure(true)} className="min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-ink-2 hover:bg-surface">
            {self ? t('Leave') : t('Remove')}
          </button>
        )}
      </div>
      {m.trade && !sure && can(house.role, 'managePeople') && (
        <button type="button" onClick={() => setChanging(true)} className="ms-11 min-h-11 rounded-full px-3 text-sm font-bold text-accent-text hover:bg-surface">
          {t('Change work')}
        </button>
      )}
      <Panel open={changing} onClose={() => setChanging(false)} title={t('What does {name} do?', { name: m.name })}>
        <WorkPicker start={{ trade: m.trade ?? 'OVERALL', scopes: m.scopes }} busy={change.isPending} done={t('Save')} onPick={(body) => change.mutate({ path: `/houses/${house.id}/members/${m.id}`, method: 'PATCH', body }, { onSuccess: () => setChanging(false) })} />
        <SendProblem error={change.error} />
      </Panel>
      {sure && (
        <div className="rise mt-3">
          <p className="mb-2 text-ink-2">{self ? t('You lose access to this house.') : t('They lose access straight away. What they added stays.')}</p>
          <div className="flex gap-2">
            <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => setSure(false)}>
              {t('Keep')}
            </Button>
            <Button variant="dark" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => send.mutate({ path: `/houses/${house.id}/members/${m.id}`, method: 'DELETE' })}>
              {self ? t('Leave') : t('Remove')}
            </Button>
          </div>
          <SendProblem error={send.error} />
        </div>
      )}
    </li>
  )
}

function InvitePanel({ house, start, findInspector }: { house: House; start: string | null; findInspector: () => void }) {
  const send = useSend<{ token: string }>()
  const [role, setRole] = useState<Role | null>(null)
  const [work, setWork] = useState<Chosen | null>(null)
  const choose = (r: Role) => {
    setRole(r)
    // A contractor's link also says what they will do.
    if (r !== 'CONTRACTOR') send.mutate({ path: `/houses/${house.id}/invites`, body: { role: r } })
  }
  const startAgain = () => {
    setRole(null)
    setWork(null)
    send.reset()
  }
  // A button that already says who to invite goes straight to the link.
  const began = useRef(false)
  useEffect(() => {
    const asked = (['OWNER', ...INVITED_ROLES] as const).find((r) => r === start)
    if (asked && !began.current) choose(asked)
    began.current = true
  }, [])
  if (role && send.data) return <ShareLink house={house} role={role} title={titleOf({ role, trade: work?.trade ?? null })} link={`${location.origin}/i/${send.data.token}`} back={startAgain} />
  if (role === 'CONTRACTOR')
    return (
      <>
        <WorkPicker
          busy={send.isPending}
          done={t('Get the link')}
          onPick={(chosen) => {
            setWork(chosen)
            send.mutate({ path: `/houses/${house.id}/invites`, body: { role, ...chosen } })
          }}
        />
        <SendProblem error={send.error} />
      </>
    )
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 font-bold">{t('Who are they?')}</p>
      {INVITED_ROLES.map((r) => (
        <button key={r} type="button" disabled={send.isPending} onClick={() => choose(r)} className="flex items-center gap-4 rounded-3xl bg-surface p-4 text-start ring-1 ring-line transition hover:ring-field">
          <span aria-hidden className="size-4 shrink-0 rounded-full ring-1 ring-field" style={{ background: HAT[r] }} />
          <span className="leading-snug">
            <span className="block font-extrabold">{tw(ROLE_LABELS[r])}</span>
            <span className="block text-ink-2">{tw(ROLE_HINTS[r])}</span>
          </span>
        </button>
      ))}
      <Button variant="quiet" onClick={findInspector}>
        {t("Don't know an inspector? Find one")}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-1 pt-3">
        <p className="text-ink-2">{t('Setting this up for its owner?')}</p>
        <Button variant="plain" className="min-h-11 px-5!" disabled={send.isPending} onClick={() => choose('OWNER')}>
          {t('Hand it to its owner')}
        </Button>
      </div>
      <SendProblem error={send.error} />
    </div>
  )
}

function ShareLink({ house, role, title, link, back }: { house: House; role: Role; title: string; link: string; back: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = `${t('Join {house} on SiteCord as {~role}:', { house: house.name, role: title })} ${link}`
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => setCopied(false),
    )
  return (
    <div className="flex flex-col gap-4">
      <p className="px-1">{role === 'OWNER' ? t('Send this link to the owner. When they ask to join, say yes and the house becomes theirs.') : t('Send this link to your {~role}. They ask to join, and you say yes.', { role: title })}</p>
      <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={pill('primary')}>
        <MessageCircle size={19} aria-hidden /> {t('Send on WhatsApp')}
      </a>
      <Button variant="plain" onClick={copy}>
        <Copy size={18} aria-hidden /> <span role="status">{copied ? t('Copied') : t('Copy the link')}</span>
      </Button>
      <p className="rounded-3xl bg-sunken px-4 py-3 text-sm break-all select-all" dir="ltr">{link}</p>
      <div className="flex flex-col items-center gap-2 rounded-3xl bg-white p-5 text-[#111]">
        <QrCode value={link} />
        <p className="text-sm font-bold">{t('Or let them scan this')}</p>
      </div>
      <p className="px-1 text-sm text-ink-2">{t('The link works for up to 14 days.')}</p>
      <Button variant="quiet" onClick={back}>
        {t('Invite someone else')}
      </Button>
    </div>
  )
}

function QrCode({ value }: { value: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(value)
    qr.make()
    const size = qr.getModuleCount()
    let path = ''
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
    return { size, path }
  }, [value])
  return (
    <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label={t('QR code for the invite link')} shapeRendering="crispEdges" className="w-full max-w-56">
      <path d={path} fill="#111111" />
    </svg>
  )
}

function Directory({ house, close }: { house: House; close: () => void }) {
  const [everywhere, setEverywhere] = useState(false)
  const { data, error, refetch } = useInspectors(everywhere ? '' : house.city)
  if (error && !data) return <LoadError error={error} retry={refetch} />
  if (!data) return <Skeleton className="h-60" />
  const here = new Set(house.members.map((m) => m.id))
  const free = data.filter((i) => !here.has(i.id))
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-ink-2">{free.length ? `${everywhere ? t('Inspectors in every city.') : t('Inspectors in {$city}.', { city: house.city })} ${t('SiteCord does not check their licences, so ask to see the PEC card.')}` : everywhere ? t('Nobody new is listed yet.') : t('Nobody new is listed in {$city} yet.', { city: house.city })}</p>
      {free.map((i) => (
        <InspectorCard key={i.id} house={house} inspector={i} close={close} />
      ))}
      {!everywhere && (
        <Button variant="quiet" onClick={() => setEverywhere(true)}>
          {t('Look in every city')}
        </Button>
      )}
    </div>
  )
}

function InspectorCard({ house, inspector: i, close }: { house: House; inspector: Inspector; close: () => void }) {
  const send = useSend()
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  return (
    <article className="rounded-3xl bg-surface p-4 ring-1 ring-line">
      <div className="flex items-center gap-3">
        <Avatar name={i.name} />
        <div className="min-w-0 flex-1 leading-snug">
          <h3 className="truncate font-extrabold">{i.name}</h3>
          <p className="text-ink-2">
            {t('{$city}, {n} years', { city: i.city, n: i.years })}
          </p>
        </div>
        <p className="shrink-0 text-end leading-snug">
          <span className="block font-extrabold">{money(i.feePaisa)}</span>
          <span className="block text-sm text-ink-2">{t('a visit')}</span>
        </p>
      </div>
      {i.about && <p className="mt-3" dir="auto">{i.about}</p>}
      <p className="mt-1 text-sm text-ink-2">{t('PEC number')}: {i.licence}</p>
      {asking ? (
        <div className="rise mt-3 flex flex-col gap-3">
          <TextArea label={t('What should they look at? (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <Button busy={send.isPending} onClick={() => send.mutate({ path: `/houses/${house.id}/inspectors/${i.id}`, body: { note } }, { onSuccess: close })}>
            {t('Send the request')}
          </Button>
          <SendProblem error={send.error} />
        </div>
      ) : (
        <Button variant="dark" className="mt-3 w-full" onClick={() => setAsking(true)}>
          {t('Ask to inspect')}
        </Button>
      )}
    </article>
  )
}
