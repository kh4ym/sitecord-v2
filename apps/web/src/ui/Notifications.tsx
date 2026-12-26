import type { Notification as Note } from '@sitecord/shared'
import { Bell } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { timeAgo } from '../lib/format.ts'
import { useMarkRead, useNotifications } from '../lib/queries.ts'
import { Button, LoadError, cn } from './basics.tsx'
import { Panel } from './Panel.tsx'

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const { data, error, refetch } = useNotifications()
  const unread = data?.unread ?? 0
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid size-11 shrink-0 place-items-center rounded-full bg-white ring-1 ring-line transition hover:ring-field"
      >
        <Bell size={20} aria-hidden />
        {unread > 0 && (
          <span key={unread} aria-hidden className="rise absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-extrabold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <Panel open={open} onClose={() => setOpen(false)} title="Notifications">
        {error && !data ? <LoadError error={error} retry={refetch} /> : <List items={data?.items ?? []} unread={unread} close={() => setOpen(false)} />}
      </Panel>
    </>
  )
}

function List({ items, unread, close }: { items: Note[]; unread: number; close: () => void }) {
  const markRead = useMarkRead()
  const navigate = useNavigate()
  const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'denied'))
  const open = (n: Note) => {
    if (!n.readAt) markRead.mutate(n.id)
    if (n.link) {
      close()
      navigate(n.link)
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {permission === 'default' && (
        <div className="rounded-2xl bg-accent-soft p-4">
          <p className="font-bold">Hear about it in other tabs too</p>
          <p className="mt-0.5 text-sm text-ink-2">Your device can alert you while SiteCord is open in the background.</p>
          <Button className="mt-3" onClick={() => Notification.requestPermission().then(setPermission)}>
            Turn on alerts
          </Button>
        </div>
      )}
      {unread > 0 && (
        <Button variant="quiet" className="self-end" busy={markRead.isPending} onClick={() => markRead.mutate(undefined)}>
          Mark all as read
        </Button>
      )}
      {items.length === 0 && <p className="py-6 text-ink-2">Nothing yet. Updates from your houses appear here as they happen.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => open(n)} className={cn('flex w-full gap-3 rounded-2xl p-4 text-left transition', n.readAt ? 'hover:bg-sunken' : 'bg-white ring-1 ring-line hover:ring-field')}>
              <span aria-hidden className={cn('mt-2 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-accent')} />
              <span className="min-w-0">
                <span className="block font-bold">
                  {!n.readAt && <span className="sr-only">Unread: </span>}
                  {n.title}
                </span>
                {n.body && <span className="mt-0.5 block text-sm text-ink-2">{n.body}</span>}
                <span className="mt-1 block text-sm text-ink-3">{timeAgo(n.createdAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
