import type { Notification } from '@sitecord/shared'
import { Bell, X } from 'lucide-react'
import { t, tm } from '../lib/lang.ts'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router'

type Toast = Pick<Notification, 'id' | 'title' | 'body' | 'link' | 'msg'>
let toasts: Toast[] = []
const listeners = new Set<() => void>()
const set = (next: Toast[]) => {
  toasts = next
  listeners.forEach((fn) => fn())
}
const dismiss = (id: string) => set(toasts.filter((t) => t.id !== id))

/** Messages someone could actually see, because the app was in front of them. */
const seen = new Set<string>()
export const wasShown = (id: string) => seen.has(id)

export function toast(t: Toast) {
  if (!document.hidden) seen.add(t.id)
  if (toasts.some((x) => x.id === t.id)) return
  set([t, ...toasts].slice(0, 3))
  setTimeout(() => dismiss(t.id), 7000)
}

export function Toasts() {
  const items = useSyncExternalStore(
    (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
    () => toasts,
  )
  return (
    <MotionConfig reducedMotion="user">
      <div role="status" className="pointer-events-none fixed inset-x-3 top-[calc(5.25rem+env(safe-area-inset-top))] z-50 flex flex-col gap-2 sm:start-auto sm:w-96">
        <AnimatePresence>
          {items.map((n) => (
            <motion.div
              key={n.id}
              layout
              initial={{ opacity: 0, y: -28, rotateX: 35 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              style={{ transformPerspective: 800 }}
              className="pointer-events-auto flex items-start gap-3 glass p-4"
            >
              <Bell size={20} aria-hidden className="mt-0.5 shrink-0 text-accent-text" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{n.msg ? tm(n.msg.title) : n.title}</p>
                {n.body && <p className="mt-0.5 text-sm text-ink-2" dir="auto">{n.msg?.body ? tm(n.msg.body) : n.body}</p>}
                {n.link && (
                  <Link to={n.link} onClick={() => dismiss(n.id)} className="mt-2 inline-block text-sm font-bold text-accent-text underline underline-offset-4">
                    {t('See it')}
                  </Link>
                )}
              </div>
              <button type="button" aria-label={t('Dismiss')} onClick={() => dismiss(n.id)} className="-m-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-sunken">
                <X size={18} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
