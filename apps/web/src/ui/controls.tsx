import { useId, type CSSProperties, type ReactNode } from 'react'
import { cn } from './basics.tsx'

/** A set of pills where one is chosen. Real radio buttons underneath, so arrow keys work. */
export function Choice<T extends string | number>({ label, value, onChange, options, hideLabel }: { label: string; value: T | null; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; hideLabel?: boolean }) {
  const name = useId()
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-2 text-sm font-bold'}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full bg-surface px-3.5 font-bold sm:px-4 ring-1 ring-line transition duration-300 hover:ring-field has-checked:bg-solid has-checked:text-on-solid has-checked:ring-0 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent-text"
          >
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Slider({ label, value, onChange, min, max, step = 1, unit, className }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit: string; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="flex items-baseline justify-between text-sm font-bold">
        {label}
        <span className="text-base font-extrabold tabular-nums">
          {value} {unit}
        </span>
      </span>
      <input
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${value} ${unit}`}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
      />
    </label>
  )
}

export const Problem = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-3xl bg-danger-soft px-5 py-3 font-bold text-danger">
      {children}
    </p>
  ) : null
