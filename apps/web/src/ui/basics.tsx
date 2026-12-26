import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { useId } from 'react'
import { initials } from '../lib/format.ts'

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-deep',
  dark: 'bg-ink text-white hover:bg-ink-2',
  plain: 'bg-white text-ink ring-1 ring-line hover:ring-field',
  quiet: 'text-ink-2 hover:bg-sunken',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  busy?: boolean
}
export function Button({ variant = 'primary', busy, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-bold transition duration-200 active:scale-[0.98] disabled:opacity-60',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </button>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}
export function Field({ label, error, hint, className, ...rest }: FieldProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">
        {label}
      </label>
      {/* 16px text stops iPhones zooming in on focus. */}
      <input
        id={id}
        {...rest}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={cn('h-12 w-full rounded-xl border bg-white px-4 text-base outline-offset-0', error ? 'border-danger' : 'border-field')}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={cn('mt-1.5 text-sm', error ? 'font-semibold text-danger' : 'text-ink-3')}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-extrabold text-accent-deep', className)}>
      {initials(name)}
    </span>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('font-display text-base font-semibold tracking-tight', className)}>SiteCord</span>
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-sunken">
      <div className="h-full origin-left rounded-full bg-accent transition-transform duration-700 ease-out" style={{ transform: `scaleX(${value / 100})` }} />
    </div>
  )
}

export function Message({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-6 ring-1 ring-line">
      <h2 className="text-lg font-extrabold">{title}</h2>
      {children && <p className="mt-1 max-w-prose text-ink-2">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export const LoadError = ({ error, retry }: { error: Error; retry: () => void }) => (
  <Message title="This didn't load" action={<Button variant="dark" onClick={retry}>Try again</Button>}>
    {error.message}
  </Message>
)

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-2xl bg-sunken', className)} />
