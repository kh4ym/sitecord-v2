import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useDemoPeople, useSignIn } from '../lib/queries.ts'
import { House3D } from '../three/House3D.tsx'
import { Avatar, Button, Field, Wordmark } from '../ui/basics.tsx'

export function SignIn() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const signIn = useSignIn()
  const { data: people } = useDemoPeople()
  const errors = signIn.error?.fields ?? {}
  const registering = mode === 'register'

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget)) as { name: string; email: string; password: string }
    signIn.mutate(registering ? { kind: 'register', input: values } : { kind: 'login', input: values })
  }
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section className="relative flex h-[44dvh] min-h-80 flex-col overflow-hidden bg-accent-soft lg:sticky lg:top-0 lg:h-dvh">
        <div className="relative z-10 p-5 sm:p-8 lg:p-12">
          <Wordmark />
          <h1 className="mt-4 max-w-[14ch] font-display text-2xl leading-tight font-semibold sm:text-4xl lg:mt-10 lg:text-5xl">Watch your house go up</h1>
        </div>
        <div className="min-h-0 flex-1">
          <House3D widthFt={35} depthFt={55} floors={2} position={6} spin label="A model of a two-storey house being built" />
        </div>
      </section>

      <main className="mx-auto w-full max-w-md px-5 py-8 sm:py-12 lg:self-center">
        <h2 className="text-2xl font-extrabold">{registering ? 'Create your account' : 'Sign in'}</h2>
        <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-4">
          {registering && <Field label="Your name" name="name" autoComplete="name" error={errors.name} />}
          <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" error={errors.email} />
          <Field label="Password" name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} hint={registering ? 'At least 8 characters' : undefined} error={errors.password} />
          {signIn.error && !Object.keys(errors).length && (
            <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 font-semibold text-danger">
              {signIn.error.message}
            </p>
          )}
          <Button type="submit" busy={signIn.isPending && signIn.variables.kind !== 'demo'}>
            {registering ? 'Create account' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-4 text-ink-2">
          {registering ? 'Already have an account?' : 'New to SiteCord?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(registering ? 'login' : 'register')
              signIn.reset()
            }}
            className="min-h-11 font-bold text-accent underline-offset-4 hover:underline"
          >
            {registering ? 'Sign in' : 'Create an account'}
          </button>
        </p>

        {!!people?.length && (
          <section className="mt-6 border-t border-line pt-6">
            <h2 className="font-extrabold">Look around with sample data</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {people.map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    disabled={signIn.isPending}
                    onClick={() => signIn.mutate({ kind: 'demo', key: p.key })}
                    className="group flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left ring-1 ring-line transition hover:ring-field"
                  >
                    <Avatar name={p.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{p.name}</span>
                      <span className="block text-sm text-ink-3">{p.blurb}</span>
                    </span>
                    <ArrowRight size={18} aria-hidden className="shrink-0 text-accent transition group-hover:translate-x-1" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}
