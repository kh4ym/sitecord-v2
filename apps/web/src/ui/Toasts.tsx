import type { Notification } from '@sitecord/shared'
import { Bell, X } from 'lucide-react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router'

type Toast = Pick<Notification, 'id' | 'title' | 'body' | 'link'>
let toasts: Toast[] = []
const listeners = new Set<() => void>()
const set = (next: Toast[]) => {
  toasts = next
  listeners.forEach((fn) => fn())
}
const dismiss = (id: string) => set(toasts.filter((t) => t.id !== id))

export function toast(t: Toast) {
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
      <div role="status" className="pointer-events-none fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 flex flex-col gap-2 sm:left-auto sm:w-96">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -28, rotateX: 35 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              style={{ transformPerspective: 800 }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl bg-ink p-4 text-white shadow-lift"
            >
              <Bell size={20} aria-hidden className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{t.title}</p>
                {t.body && <p className="mt-0.5 text-sm text-white/80">{t.body}</p>}
                {t.link && (
                  <Link to={t.link} onClick={() => dismiss(t.id)} className="mt-2 inline-block text-sm font-bold underline underline-offset-4">
                    Open
                  </Link>
                )}
              </div>
              <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="-m-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
                <X size={18} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
