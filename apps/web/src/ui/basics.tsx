import { t } from '../lib/lang.ts'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { useId } from 'react'
import { initials } from '../lib/format.ts'

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const PILL = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-bold transition duration-300 ease-out active:scale-[0.97] disabled:opacity-60'
const VARIANTS = {
  primary: 'bg-accent text-white hover:brightness-110 shadow-[0_14px_30px_-14px_#2447f5]',
  dark: 'bg-solid text-on-solid hover:opacity-85',
  plain: 'bg-surface text-ink ring-1 ring-line hover:ring-field',
  quiet: 'text-ink-2 hover:bg-sunken',
}
export const pill = (variant: keyof typeof VARIANTS, className?: string) => cn(PILL, VARIANTS[variant], className)

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  busy?: boolean
}
export function Button({ variant = 'primary', busy, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={pill(variant, className)}>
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
      <label htmlFor={id} className="mb-1.5 ms-4 block text-sm font-bold">
        {label}
      </label>
      <input
        id={id}
        dir="auto"
        {...rest}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={cn('h-13 w-full rounded-full border bg-surface px-5 text-base text-ink outline-offset-0', error ? 'border-danger' : 'border-field')}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={cn('mt-1.5 ms-4 text-sm', error ? 'font-bold text-danger' : 'text-ink-2')}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-extrabold text-accent-text', className)}>
      {initials(name)}
    </span>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('font-display text-[1.35rem] leading-none font-semibold tracking-[-0.04em]', className)}>SiteCord</span>
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1 overflow-hidden rounded-full bg-line">
      <div className="h-full origin-left rtl:origin-right rounded-full bg-accent transition-transform duration-1000 ease-out" style={{ transform: `scaleX(${value / 100})` }} />
    </div>
  )
}

export function Message({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="glass p-7">
      <h2 className="text-lg font-extrabold">{title}</h2>
      {children && <p className="mt-1 max-w-prose text-ink-2">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export const LoadError = ({ error, retry }: { error: Error; retry: () => void }) => (
  <Message title={t("This didn't load")} action={<Button variant="dark" onClick={retry}>{t('Try again')}</Button>}>
    {error.message}
  </Message>
)

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('glass animate-pulse', className)} />
