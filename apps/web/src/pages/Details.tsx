import { t, tw } from '../lib/lang.ts'
import { CITIES, WORK_LABELS, can, plotProblem, stageKeys, stagesFor, type House, type UpdateHouseInput } from '@sitecord/shared'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Trash2 } from 'lucide-react'
import { follows, hasContractor } from '../lib/house.ts'
import { gapsIn } from '../lib/trades.ts'
import { useArchiveHouse, useUpdateHouse, useWork } from '../lib/queries.ts'
import { showScene } from '../stage/store.ts'
import { Column, useCurrentHouse } from '../Shell.tsx'
import { Button, Field } from '../ui/basics.tsx'
import { Choice, Problem } from '../ui/controls.tsx'
import { PlotPicker } from '../ui/PlotPicker.tsx'
import { showHouse } from './Houses.tsx'
import { ConfirmRemove } from './site.tsx'
import { BudgetForm, SiteForm, StartForm } from './Setup.tsx'

export function Details() {
  const h = useCurrentHouse()
  useEffect(() => showScene('house', showHouse(h)), [h])
  const hired = hasContractor(h)
  const gaps = gapsIn(h)
  if (!can(h.role, 'manageHouse')) return <Navigate to={`/h/${h.id}`} replace />
  return (
    <Column>
      <h1 className="display rise text-4xl sm:text-5xl xl:text-6xl">{t('House details')}</h1>
      <div className="mt-7 flex flex-col gap-4">
        <Section house={h} title={t('Name and place')}>{(p) => <PlaceForm {...p} />}</Section>
        <Section house={h} title={t('Plot and floors')}>{(p) => <ShapeForm {...p} />}</Section>
        {(!hired || gaps.length > 0) && !h.forClient && h.percent < 100 && (
          <Section house={h} title={t('Who runs the work')}>
            {({ save, busy }) => (
              <>
                <p className="mb-4 text-ink-2">{hired ? t(h.selfRun ? 'You look after: {$work}' : 'Nobody is doing this yet: {$work}', { work: gaps.map((w) => WORK_LABELS[w]) }) : h.selfRun ? t('You are running it yourself, so you post the updates and tick the steps.') : t('Your contractor will report it once they join.')}</p>
                <Button variant="plain" className="w-full" busy={busy} onClick={() => save({ selfRun: !h.selfRun })}>
                  {h.selfRun ? t('Leave it to a contractor') : hired ? t("I'll look after these myself") : t("I'm running the work myself")}
                </Button>
              </>
            )}
          </Section>
        )}
        {/* Once the contractor reports the progress, the starting point stays where it is. */}
        {!(hired && h.startSet) && <Section house={h} title={t('Progress so far')}>
          {(p) => (
            <>
              <p className="mb-4 text-ink-2">{t('Everything before this counts as done. Steps people ticked themselves stay as they are.')}</p>
              <StartForm {...p} />
            </>
          )}
        </Section>}
        {follows(h) && <RemoveSteps house={h} />}
        <Section house={h} title={t('Budget')}>{(p) => <BudgetForm {...p} />}</Section>
        <Section house={h} title={t('Site location')}>{(p) => <SiteForm {...p} />}</Section>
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
          {update.isSuccess && t('Saved')}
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

/** A step this house doesn't need. Contractors can't remove any, so none can be skipped quietly. */
function RemoveSteps({ house: h }: { house: House }) {
  const { data } = useWork(h.id)
  const [stage, setStage] = useState(stageKeys(h.floors)[h.stageIndex]!)
  const [removing, setRemoving] = useState<string | null>(null)
  const names = stagesFor(h.floors)
  return (
    <section className="glass rise p-6" style={{ '--i': 1 } as CSSProperties}>
      <h2 className="text-lg font-extrabold">{t("Steps this house doesn't need")}</h2>
      <p className="mt-1 mb-4 text-ink-2">{t('Only you can remove a step. Your contractor can add steps, but not remove them.')}</p>
      <Choice label={t('Stage')} value={stage} onChange={setStage} options={stageKeys(h.floors).map((value, i) => ({ value, label: tw(names[i]!) }))} />
      <ul className="mt-3">
        {data?.tasks.filter((x) => x.stage === stage).map((x) => (
          <li key={x.id}>
            <div className="flex min-h-12 items-center gap-2 ps-3">
              <span className="min-w-0 flex-1 break-words" dir="auto">{tw(x.title)}</span>
              {removing !== x.id && (
                <button type="button" aria-label={t('Remove {name}', { name: tw(x.title) })} onClick={() => setRemoving(x.id)} className="grid size-11 shrink-0 place-items-center rounded-full text-danger hover:bg-danger-soft">
                  <Trash2 size={18} aria-hidden />
                </button>
              )}
            </div>
            {removing === x.id && <ConfirmRemove path={`/houses/${h.id}/tasks/${x.id}`} close={() => setRemoving(null)} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

function PlaceForm({ house, save, busy }: FormProps) {
  const [v, setV] = useState({ name: house.name, area: house.area, city: tw(house.city) })
  const field = (key: keyof typeof v) => ({ value: v[key], onChange: (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value }) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save(v)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label={t('Name')} maxLength={80} required {...field('name')} />
      <Field label={t('Area or society')} maxLength={120} {...field('area')} />
      <Field label={t('City')} list="cities" maxLength={60} minLength={2} required {...field('city')} />
      <datalist id="cities">
        {CITIES.map((c) => (
          <option key={c} value={tw(c)} />
        ))}
      </datalist>
      <Button type="submit" busy={busy}>
        {t('Save')}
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
      {problem && <Problem>{tw(problem)}</Problem>}
      <Button busy={busy} disabled={!!problem} onClick={() => save(shape)}>
        {t('Save')}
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
      <h2 className="text-lg font-extrabold">{t('Archive this house')}</h2>
      <p className="mt-1 text-ink-2">{t("It leaves everyone's list, and nothing is deleted. You can restore it from your houses.")}</p>
      <Button variant="plain" className="mt-4 w-full" onClick={() => dialog.current!.showModal()}>
        {t('Archive')}
      </Button>
      <dialog ref={dialog} aria-labelledby="archive-title" className="glass fixed m-auto w-[min(26rem,calc(100%-2rem))] p-7 text-ink backdrop:bg-[#0b0c14]/45">
        <h2 id="archive-title" className="display text-3xl">
          {t('Archive {house}?', { house: house.name })}
        </h2>
        <p className="mt-3 text-ink-2">{t('Everyone on this house loses sight of it until you restore it.')}</p>
        {archive.error && (
          <div className="mt-3">
            <Problem>{archive.error.message}</Problem>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={() => dialog.current!.close()}>
            {t('Keep it')}
          </Button>
          <Button variant="dark" busy={archive.isPending} onClick={() => archive.mutate({ id: house.id }, { onSuccess: () => navigate('/', { replace: true }) })}>
            {t('Archive')}
          </Button>
        </div>
      </dialog>
    </section>
  )
}
