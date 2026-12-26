import type { LiveEvent, NotificationList } from '@sitecord/shared'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toast } from '../ui/Toasts.tsx'

/** Keeps one live connection while signed in, and applies each update as it arrives. */
export function useLiveUpdates(userId: string | undefined) {
  const client = useQueryClient()
  useEffect(() => {
    if (!userId) return
    let source: EventSource
    let retry: ReturnType<typeof setTimeout>
    let opened = false

    const handle = (event: LiveEvent) => {
      if (event.type === 'notifications.read') return void client.invalidateQueries({ queryKey: ['notifications'] })
      if (event.type === 'house.changed') {
        client.invalidateQueries({ queryKey: ['house', event.houseId] })
        client.invalidateQueries({ queryKey: ['houses'] })
        client.invalidateQueries({ queryKey: ['joins'] })
        return
      }
      const n = event.notification
      client.invalidateQueries({ queryKey: ['joins'] })
      client.setQueryData<NotificationList>(['notifications'], (old) =>
        old && !old.items.some((x) => x.id === n.id) ? { items: [n, ...old.items], unread: old.unread + 1 } : old,
      )
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(n.title, { body: n.body ?? undefined, icon: '/icon.svg', tag: n.id })
        } catch {
          // Android Chrome only allows these from a service worker; the in-app message still shows.
        }
      }
      toast(n)
    }

    const connect = () => {
      source = new EventSource('/api/stream')
      source.addEventListener('ready', () => {
        // After a dropped connection, fetch whatever was missed.
        if (opened) client.invalidateQueries()
        opened = true
      })
      source.onmessage = (e) => handle(JSON.parse(e.data))
      source.onerror = () => {
        // The browser retries dropped connections itself, but gives up on an error response.
        if (source.readyState !== EventSource.CLOSED) return
        clearTimeout(retry)
        retry = setTimeout(() => {
          client.invalidateQueries({ queryKey: ['me'] })
          connect()
        }, 5000)
      }
    }
    connect()
    // Free the connection as soon as the page is left; reopen if the Back button restores it.
    const leave = () => {
      clearTimeout(retry)
      source.close()
    }
    const restore = (e: PageTransitionEvent) => e.persisted && connect()
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', restore)
    return () => {
      leave()
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', restore)
    }
  }, [userId, client])
}
