import { MAX_BUDGET, MIN_BUDGET, formatMoney, parseLocation, parseMoney, stagesFor, type House, type Location, type UpdateHouseInput } from '@sitecord/shared'
import { Check, ChevronDown, LocateFixed } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useUpdateHouse } from '../lib/queries.ts'
import { setStage } from '../stage/store.ts'
import { Button, Field, cn } from '../ui/basics.tsx'
import { Choice, Problem, Slider } from '../ui/controls.tsx'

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
  const problem = paisa === null ? 'Type an amount, such as 1.8 crore' : paisa < MIN_BUDGET ? 'Enter at least Rs 1 lakh' : paisa > MAX_BUDGET ? 'That is more than SiteCord can track' : undefined
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (paisa !== null && !problem) save({ budgetPaisa: paisa })
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label="Your budget" value={text} onChange={(e) => setText(e.target.value)} placeholder="1.8 crore" autoComplete="off" error={tried ? problem : undefined} hint={problem ? 'Only you and your local representative see this.' : `That's ${formatMoney(paisa!)}`} />
      <Button type="submit" busy={busy}>
        Save budget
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
    if (!navigator.geolocation) return setProblem("This browser can't share its location. Paste a map link instead.")
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        if (coords.accuracy > 150) return setProblem(`Your location is only accurate to ${Math.round(coords.accuracy)} m. Step outside and try again, or paste a map link.`)
        setText('')
        setProblem(undefined)
        setFound({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) })
      },
      () => {
        setLocating(false)
        setProblem("Your location wasn't shared. Allow it in the browser, or paste a map link.")
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (found) save({ site: found })
    else setProblem(/goo\.gl/.test(text) ? 'Short links hide the location. Open it in a browser, then copy the full address.' : 'No location found there. Paste a full Google Maps link, or coordinates like 31.47, 74.40.')
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Button variant="plain" onClick={locate} busy={locating}>
        <LocateFixed size={18} aria-hidden /> {locating ? 'Finding you' : "I'm at the site now"}
      </Button>
      <Field label="Or paste a Google Maps link" value={text} onChange={(e) => read(e.target.value)} autoComplete="off" error={problem} />
      {found && (
        <p>
          <a href={`https://www.google.com/maps?q=${found.lat},${found.lng}`} target="_blank" rel="noreferrer" className="inline-block py-1 font-bold text-accent-text underline underline-offset-4">
            Check {found.lat.toFixed(4)}, {found.lng.toFixed(4)} on the map
          </a>
        </p>
      )}
      <Button type="submit" busy={busy}>
        Save location
      </Button>
    </form>
  )
}

export function RunByForm({ house, save, busy }: StepProps) {
  const [self, setSelf] = useState<'yes' | 'no' | null>(house.selfManaged === null ? null : house.selfManaged ? 'yes' : 'no')
  return (
    <div className="flex flex-col gap-3">
      <Choice label="Who runs the work" hideLabel value={self} onChange={setSelf} options={[{ value: 'no', label: 'A contractor' }, { value: 'yes', label: 'I run it myself' }]} />
      <p className="text-ink-2">{self === 'yes' ? 'You record progress and purchases yourself.' : 'Your contractor reports progress and purchases, and you approve the money.'}</p>
      <Button busy={busy} disabled={!self} onClick={() => save({ selfManaged: self === 'yes' })}>
        Save
      </Button>
    </div>
  )
}

function StartForm({ house, save, busy }: StepProps) {
  const [stage, setStageIndex] = useState(house.stageIndex)
  const [progress, setProgress] = useState(0)
  const show = (s: number, p: number) => {
    setStageIndex(s)
    setProgress(p)
    setStage({ built: s + p / 100 })
  }
  return (
    <div className="flex flex-col gap-4">
      <Choice label="Stage under way" hideLabel value={stage} onChange={(s) => show(s, 0)} options={stagesFor(house.floors).map((label, value) => ({ value, label }))} />
      <Slider label="How much of it is done" unit="%" min={0} max={100} step={5} value={progress} onChange={(p) => show(stage, p)} />
      <Button busy={busy} onClick={() => save({ start: { stageIndex: stage, stageProgress: progress } })}>
        Save starting point
      </Button>
    </div>
  )
}

/** The short list of things worth filling in after a house is created. Each can wait. */
export function Setup({ house }: { house: House }) {
  const update = useUpdateHouse(house.id)
  const steps: { key: string; title: string; done: boolean; form: (p: StepProps) => ReactNode }[] = [
    { key: 'start', title: 'How far along is it?', done: house.startSet, form: (p) => <StartForm {...p} /> },
    { key: 'budget', title: "What's your budget?", done: house.budgetPaisa !== null, form: (p) => <BudgetForm {...p} /> },
    { key: 'run', title: 'Who runs the work?', done: house.selfManaged !== null, form: (p) => <RunByForm {...p} /> },
    { key: 'site', title: 'Where is the site?', done: house.site !== null, form: (p) => <SiteForm {...p} /> },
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
      <div className="flex items-center justify-between gap-3 pt-1 pl-4">
        <h2 id="setup" className="font-extrabold">
          Finish setting up, {done} of {steps.length} done
        </h2>
        <button type="button" onClick={() => update.mutate({ setupHidden: true })} className="min-h-11 rounded-full px-4 text-sm font-bold text-ink-2 hover:bg-sunken">
          Hide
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
                <span className="sr-only">Done</span>
              </p>
            ) : (
              <>
                <button type="button" aria-expanded={open === s.key} onClick={() => toggle(s.key)} className="flex min-h-12 w-full items-center gap-3 rounded-full px-4 text-left font-bold transition hover:bg-sunken">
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
