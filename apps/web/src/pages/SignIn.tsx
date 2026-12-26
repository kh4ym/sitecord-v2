import { ArrowRight } from 'lucide-react'
import { useEffect, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useDemoPeople, useSignIn } from '../lib/queries.ts'
import { SAMPLE_HOUSE, showScene } from '../stage/store.ts'
import { Column } from '../Shell.tsx'
import { Avatar, Button, Field } from '../ui/basics.tsx'
import { NavPill, ThemeButton } from '../ui/Nav.tsx'

export function SignIn({ registering }: { registering: boolean }) {
  const signIn = useSignIn()
  const { state } = useLocation()
  const { data: people } = useDemoPeople()
  const errors = signIn.error?.fields ?? {}
  useEffect(() => showScene('close', { shape: SAMPLE_HOUSE, built: SAMPLE_HOUSE.floors + 4, highlight: false }), [])
  const { reset } = signIn
  useEffect(reset, [registering, reset])

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget)) as { name: string; email: string; password: string }
    signIn.mutate(registering ? { kind: 'register', input: values } : { kind: 'login', input: values })
  }
  return (
    <>
      <NavPill>
        <ThemeButton />
      </NavPill>
      <Column wide>
        <h1 className="display rise text-5xl sm:text-6xl">{registering ? 'Start your record' : 'Welcome back'}</h1>
        <div className="glass rise mt-7 max-w-md p-6 sm:p-7" style={{ '--i': 1 } as React.CSSProperties}>
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            {registering && <Field label="Your name" name="name" autoComplete="name" error={errors.name} />}
            <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" error={errors.email} />
            <Field label="Password" name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} hint={registering ? 'At least 8 characters' : undefined} error={errors.password} />
            {signIn.error && !Object.keys(errors).length && (
              <p role="alert" className="rounded-3xl bg-danger-soft px-5 py-3 font-bold text-danger">
                {signIn.error.message}
              </p>
            )}
            <Button type="submit" className="mt-1" busy={signIn.isPending && signIn.variables.kind !== 'demo'}>
              {registering ? 'Create account' : 'Sign in'}
            </Button>
          </form>
          <p className="mt-4 text-center text-ink-2">
            {registering ? 'Already have an account?' : 'New to SiteCord?'}{' '}
            <Link to={registering ? '/signin' : '/join'} state={state} className="inline-block py-1 font-bold text-accent-text underline underline-offset-4">
              {registering ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </div>
        {!!people?.length && (
          <section className="glass rise mt-4 max-w-md p-3" style={{ '--i': 2 } as React.CSSProperties}>
            <h2 className="px-3 pt-2 pb-1 text-sm font-bold text-ink-2">Or look around as</h2>
            <ul className="grid sm:grid-cols-2">
              {people.map((p) => (
                <li key={p.key}>
                  <button type="button" disabled={signIn.isPending} onClick={() => signIn.mutate({ kind: 'demo', key: p.key })} className="group flex w-full items-center gap-3 rounded-full p-2 text-left transition hover:bg-sunken">
                    <Avatar name={p.name} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-bold">{p.name}</span>
                      <span className="block truncate text-sm text-ink-2">{p.blurb}</span>
                    </span>
                    <ArrowRight size={16} aria-hidden className="mr-2 shrink-0 text-accent-text transition group-hover:translate-x-1 sm:hidden" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Column>
    </>
  )
}
