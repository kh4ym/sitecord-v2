import { t, tw } from '../lib/lang.ts'
import { MAX_BUDGET, MIN_BUDGET, parseLocation, parseMoney, stagesFor, type House, type Location, type UpdateHouseInput } from '@sitecord/shared'
import { Check, ChevronDown, LocateFixed } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useUpdateHouse } from '../lib/queries.ts'
import { setStage } from '../stage/store.ts'
import { Button, Field, cn } from '../ui/basics.tsx'
import { Choice, Problem } from '../ui/controls.tsx'

type Save = (change: UpdateHouseInput) => void
interface StepProps {
  house: House
  save: Save
  busy: boolean
}

export function BudgetForm({ house, save, busy }: StepProps) {
  const [text, setText] = useState(house.budgetPaisa ? (house.budgetPaisa / 100).toLocaleString('en-IN') : '')
  const [tried, setTried] = useState(false)
  const paisa = parseMoney(text)
  const problem = paisa === null ? t('Type an amount, such as 1.8 crore') : paisa < MIN_BUDGET ? t('Enter at least Rs 1 lakh') : paisa > MAX_BUDGET ? t('That is more than SiteCord can track') : undefined
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (paisa !== null && !problem) save({ budgetPaisa: paisa })
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label={t('Your budget')} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('1.8 crore')} autoComplete="off" error={tried ? problem : undefined} hint={problem ? t('Your contractor never sees this.') : t("That's {#money}", { money: paisa! })} />
      <Button type="submit" busy={busy}>
        {t('Save budget')}
      </Button>
    </form>
  )
}

export function SiteForm({ house, save, busy }: StepProps) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<Location | null>(house.site)
  const [problem, setProblem] = useState<string>()
  const [locating, setLocating] = useState(false)
  const read = (value: string) => {
    setText(value)
    const place = parseLocation(value)
    setFound(place ?? (value.trim() ? null : house.site))
    setProblem(undefined)
  }
  const locate = () => {
    if (!navigator.geolocation) return setProblem(t("This browser can't share its location. Paste a map link instead."))
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        if (coords.accuracy > 150) return setProblem(t('Your location is only accurate to {n} m. Step outside and try again, or paste a map link.', { n: Math.round(coords.accuracy) }))
        setText('')
        setProblem(undefined)
        setFound({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) })
      },
      () => {
        setLocating(false)
        setProblem(t("Your location wasn't shared. Allow it in the browser, or paste a map link."))
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (found) save({ site: found })
    else setProblem(/goo\.gl/.test(text) ? t('Short links hide the location. Open it in a browser, then copy the full address.') : t('No location found there. Paste a full Google Maps link, or coordinates like 31.47, 74.40.'))
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Button variant="plain" onClick={locate} busy={locating}>
        <LocateFixed size={18} aria-hidden /> {locating ? t('Finding you') : t("I'm at the site now")}
      </Button>
      <Field label={t('Or paste a Google Maps link')} value={text} onChange={(e) => read(e.target.value)} autoComplete="off" error={problem} />
      {found && (
        <p>
          <a href={`https://www.google.com/maps?q=${found.lat},${found.lng}`} target="_blank" rel="noreferrer" className="inline-block py-1 font-bold text-accent-text underline underline-offset-4">
            {t('Check {place} on the map', { place: `${found.lat.toFixed(4)}, ${found.lng.toFixed(4)}` })}
          </a>
        </p>
      )}
      <Button type="submit" busy={busy}>
        {t('Save location')}
      </Button>
    </form>
  )
}

export function StartForm({ house, save, busy }: StepProps) {
  const [stage, setStageIndex] = useState(house.stageIndex)
  return (
    <div className="flex flex-col gap-4">
      <Choice
        label={t('What is being built now')}
        value={stage}
        onChange={(s) => {
          setStageIndex(s)
          setStage({ built: s })
        }}
        options={stagesFor(house.floors).map((label, value) => ({ value, label: tw(label) }))}
      />
      <Button busy={busy} onClick={() => save({ startStage: stage })}>
        {t('Save')}
      </Button>
    </div>
  )
}

/** The short list of things worth filling in after a house is created. Each can wait. */
export function Setup({ house }: { house: House }) {
  const update = useUpdateHouse(house.id)
  const steps: { key: string; title: string; done: boolean; form: (p: StepProps) => ReactNode }[] = [
    { key: 'start', title: t('How far along is it?'), done: house.startSet, form: (p) => <StartForm {...p} /> },
    { key: 'budget', title: t("What's your budget?"), done: house.budgetPaisa !== null, form: (p) => <BudgetForm {...p} /> },
    { key: 'site', title: t('Where is the site?'), done: house.site !== null, form: (p) => <SiteForm {...p} /> },
  ]
  const done = steps.filter((s) => s.done).length
  const [open, setOpen] = useState<string | null>(null)
  if (house.setupHidden || done === steps.length) return null

  const toggle = (key: string | null) => {
    if (open === 'start') setStage({ built: house.stageIndex + house.stageProgress / 100 })
    update.reset()
    setOpen(open === key ? null : key)
  }
  const save: Save = (change) => update.mutate(change, { onSuccess: () => setOpen(null) })
  return (
    <section aria-labelledby="setup" className="glass rise mt-7 p-3" style={{ '--i': 1 } as CSSProperties}>
      <div className="flex items-center justify-between gap-3 pt-1 ps-4">
        <h2 id="setup" className="font-extrabold">
          {t('Finish setting up, {n} of {total} done', { n: done, total: steps.length })}
        </h2>
        <button type="button" onClick={() => update.mutate({ setupHidden: true })} className="min-h-11 rounded-full px-4 text-sm font-bold text-ink-2 hover:bg-sunken">
          {t('Hide')}
        </button>
      </div>
      <ul>
        {steps.map((s) => (
          <li key={s.key}>
            {s.done ? (
              <p className="flex min-h-12 items-center gap-3 px-4 text-ink-2">
                <span aria-hidden className="grid size-5 place-items-center rounded-full bg-solid text-on-solid">
                  <Check size={12} strokeWidth={3.5} />
                </span>
                {s.title}
                <span className="sr-only">{t('Done')}</span>
              </p>
            ) : (
              <>
                <button type="button" aria-expanded={open === s.key} onClick={() => toggle(s.key)} className="flex min-h-12 w-full items-center gap-3 rounded-full px-4 text-start font-bold transition hover:bg-sunken">
                  <span aria-hidden className="size-5 rounded-full ring-1 ring-field" />
                  <span className="flex-1">{s.title}</span>
                  <ChevronDown size={18} aria-hidden className={cn('transition duration-500', open === s.key && 'rotate-180')} />
                </button>
                {open === s.key && (
                  <div className="rise flex flex-col gap-3 px-4 pt-2 pb-5">
                    {s.form({ house, save, busy: update.isPending })}
                    {update.error && <Problem>{Object.values(update.error.fields)[0] ?? update.error.message}</Problem>}
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
