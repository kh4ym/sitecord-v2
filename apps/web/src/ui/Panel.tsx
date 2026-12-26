import { focusHeading } from '../lib/focus.ts'
import { t } from '../lib/lang.ts'
import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/** A native dialog: a sheet from the bottom on phones, a side panel on larger screens. */
export function Panel({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={() => {
        onClose()
        // The browser returns focus to what opened the panel. If that was on another page, start at this page's heading.
        requestAnimationFrame(() => document.activeElement === document.body && focusHeading())
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="glass fixed m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden rounded-b-none text-ink transition duration-500 ease-out backdrop:bg-[#0b0c14]/35 starting:open:translate-y-full sm:mt-3 sm:me-3 sm:ms-auto sm:h-[calc(100dvh-1.5rem)] sm:max-h-none sm:w-[26rem] sm:rounded-b-[1.75rem] sm:starting:open:translate-x-full sm:rtl:starting:open:-translate-x-full sm:starting:open:translate-y-0"
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col sm:h-full sm:max-h-none">
          <div className="flex items-center justify-between gap-3 px-6 pt-6 pb-4">
            <h2 className="display text-3xl">{title}</h2>
            <button type="button" aria-label={t('Close')} onClick={onClose} className="-me-2 grid size-11 place-items-center rounded-full hover:bg-sunken">
              <X size={20} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
        </div>
      )}
    </dialog>
  )
}
