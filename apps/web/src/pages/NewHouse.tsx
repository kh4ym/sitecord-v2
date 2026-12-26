import { t, tw } from '../lib/lang.ts'
import { CITIES, createHouseSchema } from '@sitecord/shared'
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { nameFor } from '../lib/house.ts'
import { useCreateHouse } from '../lib/queries.ts'
import { MAX_STAGE, showScene, type HouseShape } from '../stage/store.ts'
import { AppNav, Column } from '../Shell.tsx'
import { Button, Field } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { PlotPicker } from '../ui/PlotPicker.tsx'

const START: HouseShape = { widthFt: 35, depthFt: 65, floors: 2 }

export function NewHouse() {
  const navigate = useNavigate()
  const create = useCreateHouse()
  const forClient = useSearchParams()[0].has('client')
  const [id] = useState(() => crypto.randomUUID())
  const [shape, setShape] = useState(START)
  const [city, setCity] = useState('')
  const [area, setArea] = useState('')
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  // The finished house stands in the scene while it is being designed.
  useEffect(() => showScene('house', { shape: START, built: MAX_STAGE, highlight: false }), [])

  const input = { id, ...shape, city, area, name, forClient }
  const checked = createHouseSchema.safeParse(input)
  const problems: Record<string, string> = { ...create.error?.fields }
  if (tried && !checked.success) for (const issue of checked.error.issues) problems[String(issue.path[0])] ??= tw(issue.message)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!checked.success) {
      if (checked.error.issues.some((i) => i.path[0] === 'city')) document.querySelector<HTMLInputElement>('input[name=city]')?.focus()
      return
    }
    create.mutate({ ...input, name: name.trim() || nameFor(shape.widthFt, shape.depthFt, city) }, { onSuccess: () => navigate(`/h/${id}`, { replace: true }) })
  }
  return (
    <>
      <AppNav />
      <Column wide tight>
        <h1 className="display rise text-4xl sm:text-6xl">{forClient ? t("Shape your client's house") : t('Shape your house')}</h1>
        <form onSubmit={submit} noValidate className="glass rise mt-4 flex max-w-xl flex-col gap-4 p-5 sm:mt-7 sm:gap-5 sm:p-7" style={{ '--i': 1 } as CSSProperties}>
          <p className="figure text-4xl sm:text-6xl" aria-live="polite">
            {(shape.widthFt * shape.depthFt).toLocaleString('en-IN')}
            <span className="ms-2 text-xl tracking-normal">{t('sq ft plot')}</span>
          </p>
          <PlotPicker value={shape} onChange={setShape} />
          {problems.depthFt && <Problem>{problems.depthFt}</Problem>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('City')} name="city" value={city} onChange={(e) => setCity(e.target.value)} list="cities" autoComplete="address-level2" maxLength={60} error={problems.city} />
            <Field label={t('Area or society (optional)')} name="area" value={area} onChange={(e) => setArea(e.target.value)} maxLength={120} error={problems.area} />
          </div>
          <datalist id="cities">
            {CITIES.map((c) => (
              <option key={c} value={tw(c)} />
            ))}
          </datalist>
          <Field label={t('Name (optional)')} name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={nameFor(shape.widthFt, shape.depthFt, city)} maxLength={80} error={problems.name} />
          {create.error && !Object.keys(create.error.fields).length && <Problem>{create.error.message}</Problem>}
          <Button type="submit" busy={create.isPending}>
            {t('Create this house')}
          </Button>
        </form>
      </Column>
    </>
  )
}
