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
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed m-0 mt-auto max-h-[85dvh] w-full max-w-none translate-y-0 overflow-hidden rounded-t-3xl bg-canvas text-ink shadow-lift transition duration-300 ease-out backdrop:bg-ink/40 starting:open:translate-y-full sm:mt-0 sm:ml-auto sm:h-dvh sm:max-h-none sm:w-[26rem] sm:rounded-none sm:rounded-l-3xl sm:starting:open:translate-x-full sm:starting:open:translate-y-0"
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col sm:h-full sm:max-h-none">
          <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <h2 className="text-xl font-extrabold">{title}</h2>
            <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-sunken">
              <X size={20} />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
        </div>
      )}
    </dialog>
  )
}
