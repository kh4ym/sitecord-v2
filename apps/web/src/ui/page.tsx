// Small pieces the house pages share.
import { useCallback, useId, useState, type CSSProperties, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { useSearchParams } from 'react-router'
import type { ApiError } from '../lib/api.ts'
import { cn } from './basics.tsx'
import { Problem } from './controls.tsx'

export const Title = ({ children }: { children: ReactNode }) => <h1 className="display rise text-4xl sm:text-5xl xl:text-6xl">{children}</h1>

export const Card = ({ title, aside, children, i = 1, list, className }: { title?: string; aside?: ReactNode; children: ReactNode; i?: number; /** Rows run nearly to the edges, so their highlight has room. */ list?: boolean; className?: string }) => (
  <section aria-label={title} className={cn('glass rise mt-4', list ? 'p-3' : 'p-5 sm:p-6', className)} style={{ '--i': i } as CSSProperties}>
    {title && (
      <div className={cn('mb-2 flex min-h-7 items-center justify-between gap-3', list && 'px-3 pt-3')}>
        <h2 className="text-lg font-extrabold">{title}</h2>
        {aside}
      </div>
    )}
    {children}
  </section>
)

/** Whether a panel is open lives in the address, so Back closes it and alerts can link straight to it. */
export function usePanel(name: string): [string | null, (value: string | null) => void] {
  const [params, setParams] = useSearchParams()
  const set = useCallback((value: string | null) => setParams(value === null ? {} : { [name]: value }, { replace: value === null }), [name, setParams])
  return [params.get(name), set]
}

/** An id chosen once per form, so sending again after a lost connection can't add it twice. */
export const useNewId = () => useState(() => crypto.randomUUID())[0]

interface AreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  error?: string
}
export function TextArea({ label, error, ...rest }: AreaProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 ms-4 block text-sm font-bold">
        {label}
      </label>
      <textarea
        id={id}
        dir="auto"
        rows={3}
        {...rest}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-note` : undefined}
        className={cn('block w-full resize-y rounded-3xl border bg-surface px-5 py-3 text-base text-ink outline-offset-0', error ? 'border-danger' : 'border-field')}
      />
      {error && (
        <p id={`${id}-note`} className="mt-1.5 ms-4 text-sm font-bold text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** An error that doesn't belong to one field. */
export const SendProblem = ({ error }: { error: ApiError | null }) => (error && !Object.keys(error.fields).length ? <Problem>{error.message}</Problem> : null)
