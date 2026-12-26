import { INVITED_ROLES, ROLE_HINTS, ROLE_LABELS, can, formatMoney, type House, type Inspector, type InvitedRole, type Member } from '@sitecord/shared'
import { Copy, MessageCircle, Search, UserPlus } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useState } from 'react'
import { useHouseJoins, useInspectors, useMe, useSend } from '../lib/queries.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { HAT, showScene } from '../stage/store.ts'
import { Avatar, Button, LoadError, Skeleton, pill } from '../ui/basics.tsx'
import { Card, SendProblem, TextArea, Title, usePanel } from '../ui/page.tsx'
import { Panel } from '../ui/Panel.tsx'
import { JoinAnswer } from './joins.tsx'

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
      <Title>People</Title>
      {owner && (
        <div className="rise mt-6 flex flex-col gap-2">
          <Button onClick={() => setInviting('1')}>
            <UserPlus size={19} aria-hidden /> Invite someone
          </Button>
          <Button variant="plain" onClick={() => setFinding('1')}>
            <Search size={18} aria-hidden /> Find an inspector
          </Button>
        </div>
      )}
      {joins?.map((j) => (
        <Card key={j.id}>
          <p className="font-extrabold">{j.awaiting === 'OWNER' ? `${j.person} wants to join` : `You asked ${j.person}`}</p>
          <p className="text-ink-2">{j.awaiting === 'OWNER' ? `As ${ROLE_LABELS[j.role].toLowerCase()}. Say yes only if you know them.` : 'Waiting for them to answer.'}</p>
          {j.awaiting === 'OWNER' ? <JoinAnswer join={j} yes="Yes, add them" no="No" /> : <JoinAnswer join={j} no="Cancel" />}
        </Card>
      ))}
      <Card list>
        <ul onPointerLeave={() => setPicked(null)}>
          {members.map((m, i) => (
            <Person key={m.id} house={h} member={m} onPoint={() => setPicked(i < 5 ? i : null)} />
          ))}
        </ul>
      </Card>
      <Panel open={!!inviting && owner} onClose={() => setInviting(null)} title="Invite someone">
        <InvitePanel house={h} findInspector={() => setFinding('1')} />
      </Panel>
      <Panel open={!!finding && owner} onClose={() => setFinding(null)} title="Find an inspector">
        <Directory house={h} close={() => setFinding(null)} />
      </Panel>
    </Column>
  )
}

function Person({ house, member: m, onPoint }: { house: House; member: Member; onPoint: () => void }) {
  const { data: me } = useMe()
  const send = useSend()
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
            {self && ' (you)'}
          </span>
          <span className="flex items-center gap-2 text-ink-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full ring-1 ring-field" style={{ background: HAT[m.role] }} />
            {ROLE_LABELS[m.role]}
          </span>
        </span>
        {removable && !sure && (
          <button type="button" aria-label={self ? 'Leave this house' : `Remove ${m.name}`} onClick={() => setSure(true)} className="min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-ink-2 hover:bg-surface">
            {self ? 'Leave' : 'Remove'}
          </button>
        )}
      </div>
      {sure && (
        <div className="rise mt-3">
          <p className="mb-2 text-ink-2">{self ? 'You lose access to this house.' : 'They lose access straight away. What they added stays.'}</p>
          <div className="flex gap-2">
            <Button variant="plain" className="min-h-11 flex-1 px-3!" onClick={() => setSure(false)}>
              Keep
            </Button>
            <Button variant="dark" className="min-h-11 flex-1 px-3!" busy={send.isPending} onClick={() => send.mutate({ path: `/houses/${house.id}/members/${m.id}`, method: 'DELETE' })}>
              {self ? 'Leave' : 'Remove'}
            </Button>
          </div>
          <SendProblem error={send.error} />
        </div>
      )}
    </li>
  )
}

function InvitePanel({ house, findInspector }: { house: House; findInspector: () => void }) {
  const send = useSend<{ token: string }>()
  const [role, setRole] = useState<InvitedRole | null>(null)
  const choose = (r: InvitedRole) => {
    setRole(r)
    send.mutate({ path: `/houses/${house.id}/invites`, body: { role: r } })
  }
  if (role && send.data) return <ShareLink house={house} role={role} link={`${location.origin}/i/${send.data.token}`} back={() => setRole(null)} />
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 font-bold">Who are they?</p>
      {INVITED_ROLES.map((r) => (
        <button key={r} type="button" disabled={send.isPending} onClick={() => choose(r)} className="flex items-center gap-4 rounded-3xl bg-surface p-4 text-left ring-1 ring-line transition hover:ring-field">
          <span aria-hidden className="size-4 shrink-0 rounded-full ring-1 ring-field" style={{ background: HAT[r] }} />
          <span className="leading-snug">
            <span className="block font-extrabold">{ROLE_LABELS[r]}</span>
            <span className="block text-ink-2">{ROLE_HINTS[r]}</span>
          </span>
        </button>
      ))}
      <Button variant="quiet" onClick={findInspector}>
        Don't know an inspector? Find one
      </Button>
      <SendProblem error={send.error} />
    </div>
  )
}

function ShareLink({ house, role, link, back }: { house: House; role: InvitedRole; link: string; back: () => void }) {
  const [copied, setCopied] = useState(false)
  const name = ROLE_LABELS[role].toLowerCase()
  const text = `Join ${house.name} on SiteCord as ${name}: ${link}`
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => setCopied(false),
    )
  return (
    <div className="flex flex-col gap-4">
      <p className="px-1">Send this link to your {name}. They ask to join, and you say yes.</p>
      <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={pill('primary')}>
        <MessageCircle size={19} aria-hidden /> Send on WhatsApp
      </a>
      <Button variant="plain" onClick={copy}>
        <Copy size={18} aria-hidden /> <span role="status">{copied ? 'Copied' : 'Copy the link'}</span>
      </Button>
      <p className="rounded-3xl bg-sunken px-4 py-3 text-sm break-all select-all">{link}</p>
      <div className="flex flex-col items-center gap-2 rounded-3xl bg-white p-5 text-[#111]">
        <QrCode value={link} />
        <p className="text-sm font-bold">Or let them scan this</p>
      </div>
      <p className="px-1 text-sm text-ink-2">The link works for up to 14 days.</p>
      <Button variant="quiet" onClick={back}>
        Invite someone else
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
    <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label="QR code for the invite link" shapeRendering="crispEdges" className="w-full max-w-56">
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
      <p className="px-1 text-ink-2">{free.length ? `Inspectors ${everywhere ? 'in every city' : `in ${house.city}`}. SiteCord does not check their licences, so ask to see the PEC card.` : `Nobody new is listed ${everywhere ? 'yet' : `in ${house.city} yet`}.`}</p>
      {free.map((i) => (
        <InspectorCard key={i.id} house={house} inspector={i} close={close} />
      ))}
      {!everywhere && (
        <Button variant="quiet" onClick={() => setEverywhere(true)}>
          Look in every city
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
            {i.city}, {i.years} years
          </p>
        </div>
        <p className="shrink-0 text-right leading-snug">
          <span className="block font-extrabold">{formatMoney(i.feePaisa)}</span>
          <span className="block text-sm text-ink-2">a visit</span>
        </p>
      </div>
      {i.about && <p className="mt-3">{i.about}</p>}
      <p className="mt-1 text-sm text-ink-2">PEC number: {i.licence}</p>
      {asking ? (
        <div className="rise mt-3 flex flex-col gap-3">
          <TextArea label="What should they look at? (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <Button busy={send.isPending} onClick={() => send.mutate({ path: `/houses/${house.id}/inspectors/${i.id}`, body: { note } }, { onSuccess: close })}>
            Send the request
          </Button>
          <SendProblem error={send.error} />
        </div>
      ) : (
        <Button variant="dark" className="mt-3 w-full" onClick={() => setAsking(true)}>
          Ask to inspect
        </Button>
      )}
    </article>
  )
}
