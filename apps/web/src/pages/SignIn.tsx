import { t, tw } from '../lib/lang.ts'
import { ArrowRight } from 'lucide-react'
import { useEffect, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useDemoPeople, useSignIn, useSignInOptions } from '../lib/queries.ts'
import { SAMPLE_HOUSE, showScene } from '../stage/store.ts'
import { Column } from '../Shell.tsx'
import { Avatar, Button, Field, pill } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { LangButton, NavPill, ThemeButton } from '../ui/Nav.tsx'
import { EnterCode } from './Passwords.tsx'

export function SignIn({ registering }: { registering: boolean }) {
  const signIn = useSignIn()
  const { state } = useLocation()
  const { data: people } = useDemoPeople()
  const { data: options } = useSignInOptions()
  const [params] = useSearchParams()
  const errors = signIn.error?.fields ?? {}
  const back = params.get('google')
  useEffect(() => showScene('close', { shape: SAMPLE_HOUSE, built: SAMPLE_HOUSE.floors + 4, highlight: false }), [])
  const { reset } = signIn
  useEffect(reset, [registering, reset])

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget)) as { name: string; email: string; password: string }
    signIn.mutate(registering ? { kind: 'register', input: values } : { kind: 'login', input: values })
  }
  if (signIn.data && 'token' in signIn.data) return <EnterCode sent={signIn.data} startAgain={reset} />
  return (
    <>
      <NavPill>
        <LangButton />
        <ThemeButton />
      </NavPill>
      <Column wide>
        <h1 className="display rise text-5xl sm:text-6xl">{registering ? t('Start your record') : t('Welcome back')}</h1>
        <div className="glass rise mt-7 max-w-md p-6 sm:p-7" style={{ '--i': 1 } as React.CSSProperties}>
          {back && !signIn.error && (
            <div className="mb-4">
              <Problem>{back === 'cancelled' ? t('You left Google before finishing. Try again, or use your email.') : back === 'unverified' ? t('Google has not confirmed that email yet') : t('Google sign-in did not finish. Try again.')}</Problem>
            </div>
          )}
          {options?.google && (
            <>
              {/* A full page visit rather than a request: Google takes over from here. */}
              <a href={`/api/auth/google?to=${encodeURIComponent(state?.from ?? '/')}`} className={pill('plain', 'w-full')}>
                <GoogleMark /> {t('Continue with Google')}
              </a>
              <p className="my-4 flex items-center gap-3 text-sm text-ink-2 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t('or with your email')}</p>
            </>
          )}
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            {registering && <Field label={t('Your name')} name="name" autoComplete="name" error={errors.name} />}
            <Field label={t('Email')} name="email" type="email" inputMode="email" autoComplete="email" error={errors.email} />
            <Field label={t('Password')} name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} hint={registering ? t('At least 8 characters') : undefined} error={errors.password} />
            {!registering && options?.email && (
              <Link to="/forgot" className="-mt-2 ms-4 self-start py-1 text-sm font-bold text-accent-text underline underline-offset-4">
                {t('Forgot your password?')}
              </Link>
            )}
            {signIn.error && !Object.keys(errors).length && (
              <p role="alert" className="rounded-3xl bg-danger-soft px-5 py-3 font-bold text-danger">
                {signIn.error.message}
              </p>
            )}
            <Button type="submit" className="mt-1" busy={signIn.isPending && signIn.variables.kind !== 'demo'}>
              {registering ? t('Create account') : t('Sign in')}
            </Button>
          </form>
          <p className="mt-4 text-center text-ink-2">
            {registering ? t('Already have an account?') : t('New to SiteCord?')}{' '}
            <Link to={registering ? '/signin' : '/join'} state={state} className="inline-block py-1 font-bold text-accent-text underline underline-offset-4">
              {registering ? t('Sign in') : t('Create an account')}
            </Link>
          </p>
        </div>
        {!!people?.length && (
          <section className="glass rise mt-4 max-w-md p-3" style={{ '--i': 2 } as React.CSSProperties}>
            <h2 className="px-3 pt-2 pb-1 text-sm font-bold text-ink-2">{t('Or look around as')}</h2>
            <ul className="grid sm:grid-cols-2">
              {people.map((p) => (
                <li key={p.key}>
                  <button type="button" disabled={signIn.isPending} onClick={() => signIn.mutate({ kind: 'demo', key: p.key })} className="group flex w-full items-center gap-3 rounded-full p-2 text-start transition hover:bg-sunken">
                    <Avatar name={p.name} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-bold">{p.name}</span>
                      <span className="block truncate text-sm text-ink-2">{tw(p.blurb)}</span>
                    </span>
                    <ArrowRight size={16} aria-hidden className="me-2 shrink-0 text-accent-text transition rtl:-scale-x-100 sm:hidden" />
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

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)
