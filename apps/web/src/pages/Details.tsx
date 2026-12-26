import { CITIES, can, plotProblem, type House, type UpdateHouseInput } from '@sitecord/shared'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useArchiveHouse, useUpdateHouse } from '../lib/queries.ts'
import { showScene } from '../stage/store.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { Button, Field } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { PlotPicker } from '../ui/PlotPicker.tsx'
import { showHouse } from './Houses.tsx'
import { BudgetForm, RunByForm, SiteForm } from './Setup.tsx'

export function Details() {
  const h = useCurrentHouse()
  useEffect(() => showScene('house', showHouse(h)), [h])
  if (!can(h.role, 'manageHouse', h)) return <Navigate to={`/h/${h.id}`} replace />
  return (
    <Column>
      <h1 className="display rise text-5xl xl:text-6xl">House details</h1>
      <div className="mt-7 flex flex-col gap-4">
        <Section house={h} title="Name and place">{(p) => <PlaceForm {...p} />}</Section>
        <Section house={h} title="Plot and floors">{(p) => <ShapeForm {...p} />}</Section>
        <Section house={h} title="Budget">{(p) => <BudgetForm {...p} />}</Section>
        <Section house={h} title="Who runs the work">{(p) => <RunByForm {...p} />}</Section>
        <Section house={h} title="Site location">{(p) => <SiteForm {...p} />}</Section>
        <Archive house={h} />
      </div>
    </Column>
  )
}

interface FormProps {
  house: House
  save: (change: UpdateHouseInput) => void
  busy: boolean
}
/** Each part saves on its own and says so. */
function Section({ house, title, children }: { house: House; title: string; children: (p: FormProps) => ReactNode }) {
  const update = useUpdateHouse(house.id)
  return (
    <section className="glass rise p-6" style={{ '--i': 1 } as CSSProperties}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-extrabold">{title}</h2>
        <p role="status" className="text-sm font-bold text-accent-text">
          {update.isSuccess && 'Saved'}
        </p>
      </div>
      {children({ house, save: (change) => update.mutate(change), busy: update.isPending })}
      {update.error && (
        <div className="mt-3">
          <Problem>{Object.values(update.error.fields)[0] ?? update.error.message}</Problem>
        </div>
      )}
    </section>
  )
}

function PlaceForm({ house, save, busy }: FormProps) {
  const [v, setV] = useState({ name: house.name, area: house.area, city: house.city })
  const field = (key: keyof typeof v) => ({ value: v[key], onChange: (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value }) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save(v)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="Name" maxLength={80} required {...field('name')} />
      <Field label="Area or society" maxLength={120} {...field('area')} />
      <Field label="City" list="cities" maxLength={60} minLength={2} required {...field('city')} />
      <datalist id="cities">
        {CITIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Button type="submit" busy={busy}>
        Save
      </Button>
    </form>
  )
}

function ShapeForm({ house, save, busy }: FormProps) {
  const [shape, setShape] = useState({ widthFt: house.widthFt, depthFt: house.depthFt, floors: house.floors })
  const problem = plotProblem(shape.widthFt, shape.depthFt)
  return (
    <div className="flex flex-col gap-5">
      <PlotPicker value={shape} onChange={setShape} />
      {problem && <Problem>{problem}</Problem>}
      <Button busy={busy} disabled={!!problem} onClick={() => save(shape)}>
        Save
      </Button>
    </div>
  )
}

function Archive({ house }: { house: House }) {
  const archive = useArchiveHouse()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <section className="glass rise p-6" style={{ '--i': 1 } as CSSProperties}>
      <h2 className="text-lg font-extrabold">Archive this house</h2>
      <p className="mt-1 text-ink-2">It leaves everyone's list, and nothing is deleted. You can restore it from your houses.</p>
      <Button variant="plain" className="mt-4 w-full" onClick={() => dialog.current!.showModal()}>
        Archive
      </Button>
      <dialog ref={dialog} aria-labelledby="archive-title" className="glass fixed m-auto w-[min(26rem,calc(100%-2rem))] p-7 text-ink backdrop:bg-[#0b0c14]/45">
        <h2 id="archive-title" className="display text-3xl">
          Archive {house.name}?
        </h2>
        <p className="mt-3 text-ink-2">Everyone on this house loses sight of it until you restore it.</p>
        {archive.error && (
          <div className="mt-3">
            <Problem>{archive.error.message}</Problem>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={() => dialog.current!.close()}>
            Keep it
          </Button>
          <Button variant="dark" busy={archive.isPending} onClick={() => archive.mutate({ id: house.id }, { onSuccess: () => navigate('/', { replace: true }) })}>
            Archive
          </Button>
        </div>
      </dialog>
    </section>
  )
}
