import { CITIES, formatMoney, parseMoney, type InspectorProfile } from '@sitecord/shared'
import { useEffect, useState, type FormEvent } from 'react'
import { useMyInspectorProfile, useSend } from '../lib/queries.ts'
import { AppNav, Column } from '../Shell.tsx'
import { HAT, showScene } from '../stage/store.ts'
import { Button, Field, LoadError, Skeleton } from '../ui/basics.tsx'
import { Card, SendProblem, TextArea, Title } from '../ui/page.tsx'

export function InspectorListing() {
  const { data, error, refetch } = useMyInspectorProfile()
  useEffect(() => showScene('people', { hats: [HAT.INSPECTOR], picked: 0 }), [])
  return (
    <>
      <AppNav />
      <Column wide>
        <Title>Inspect houses</Title>
        <p className="rise mt-3 max-w-md text-ink-2">Owners nearby can find you here and ask you to look at their house. You choose which ones to accept.</p>
        <Card className="mt-6 max-w-md">{error ? <LoadError error={error} retry={refetch} /> : data === undefined ? <Skeleton className="h-60" /> : <ListingForm profile={data} />}</Card>
      </Column>
    </>
  )
}

function ListingForm({ profile }: { profile: InspectorProfile | null }) {
  const send = useSend()
  const [v, setV] = useState({ city: profile?.city ?? '', years: String(profile?.years ?? ''), fee: profile ? String(profile.feePaisa / 100) : '', licence: profile?.licence ?? '', about: profile?.about ?? '' })
  const [tried, setTried] = useState(false)
  const paisa = parseMoney(v.fee)
  const errors = send.error?.fields ?? {}
  const field = (key: keyof typeof v) => ({ value: v[key], onChange: (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value }) })
  const save = (listed: boolean) => {
    setTried(true)
    if (paisa && v.years.trim()) send.mutate({ path: '/me/inspector', method: 'PUT', body: { city: v.city, years: Number(v.years), feePaisa: paisa, licence: v.licence, about: v.about, listed } })
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save(true)
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="City" list="cities" maxLength={60} {...field('city')} error={errors.city} />
      <datalist id="cities">
        {CITIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Field label="PEC number" maxLength={40} {...field('licence')} error={errors.licence} />
      <Field label="Years of experience" inputMode="numeric" {...field('years')} onChange={(e) => setV({ ...v, years: e.target.value.replace(/\D/g, '').slice(0, 2) })} error={tried && !v.years ? 'Enter a number' : errors.years} />
      <Field label="Fee for one visit" placeholder="15,000" {...field('fee')} error={tried && !paisa ? 'Type an amount, such as 15,000' : errors.feePaisa} hint={paisa ? `That's ${formatMoney(paisa)}` : undefined} />
      <TextArea label="About you (optional)" maxLength={600} {...field('about')} />
      <SendProblem error={send.error} />
      <Button type="submit" busy={send.isPending}>
        {profile?.listed ? 'Save' : 'List me'}
      </Button>
      {profile?.listed && (
        <Button variant="quiet" busy={send.isPending} onClick={() => save(false)}>
          Stop showing me
        </Button>
      )}
      <p role="status" className="text-center font-bold text-accent-text empty:hidden">
        {send.isSuccess && (profile?.listed ? 'Saved. Owners can find you.' : 'Saved. You are not shown to owners.')}
      </p>
    </form>
  )
}
