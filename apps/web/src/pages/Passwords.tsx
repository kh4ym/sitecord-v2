// The steps around signing in: typing the emailed code, asking for a password link, and choosing a new password.
import { latinDigits, type CodeSent } from '@sitecord/shared'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, type ApiError } from '../lib/api.ts'
import { t } from '../lib/lang.ts'
import { useForgot, useSignIn } from '../lib/queries.ts'
import { Column } from '../Shell.tsx'
import { SAMPLE_HOUSE, showScene } from '../stage/store.ts'
import { Button, Field, pill } from '../ui/basics.tsx'
import { Problem } from '../ui/controls.tsx'
import { LangButton, NavPill, ThemeButton } from '../ui/Nav.tsx'
import { SendProblem } from '../ui/page.tsx'

function Page({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => showScene('close', { shape: SAMPLE_HOUSE, built: SAMPLE_HOUSE.floors + 4, highlight: false }), [])
  return (
    <>
      <NavPill>
        <LangButton />
        <ThemeButton />
      </NavPill>
      <Column wide>
        <h1 className="display rise text-5xl sm:text-6xl">{title}</h1>
        <div className="glass rise mt-7 max-w-md p-6 sm:p-7" style={{ '--i': 1 } as CSSProperties}>
          {children}
        </div>
      </Column>
    </>
  )
}

export function EnterCode({ sent, startAgain }: { sent: CodeSent; startAgain: () => void }) {
  const signIn = useSignIn()
  const again = useMutation<unknown, ApiError, void>({ mutationFn: () => api('/auth/code/again', { body: { token: sent.token } }) })
  const [code, setCode] = useState('')
  const send = (typed: string) => signIn.mutate({ kind: 'code', input: { token: sent.token, code: typed } })
  const type = (value: string) => {
    const typed = latinDigits(value).replace(/\D/g, '').slice(0, 6)
    setCode(typed)
    signIn.reset()
    if (typed.length === 6 && typed !== code) send(typed)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!signIn.isPending) send(code)
  }
  return (
    <Page title={t('Check your email')}>
      <p className="text-ink-2">
        {t('We sent a 6 number code to:')} <bdi className="block font-bold break-words text-ink">{sent.email}</bdi>
      </p>
      <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-4">
        <Field label={t('Code')} name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus dir="ltr" value={code} onChange={(e) => type(e.target.value)} error={signIn.error?.fields.code} hint={t("It works for 10 minutes. Look in spam if you can't see it.")} />
        <SendProblem error={signIn.error} />
        <Button type="submit" busy={signIn.isPending}>
          {t('Continue')}
        </Button>
      </form>
      <p role="status" className="mt-4 text-center font-bold text-accent-text empty:hidden">
        {again.isSuccess && t('A new code is on its way.')}
      </p>
      {again.error && (
        <div className="mt-4">
          <Problem>{again.error.message}</Problem>
        </div>
      )}
      <div className="mt-3 flex flex-wrap justify-center gap-1">
        <Button variant="quiet" className="px-4!" busy={again.isPending} onClick={() => again.mutate()}>
          {t('Send a new code')}
        </Button>
        <Button variant="quiet" className="px-4!" onClick={startAgain}>
          {t('Use another email')}
        </Button>
      </div>
    </Page>
  )
}

export function Forgot() {
  const forgot = useForgot()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    forgot.mutate(String(new FormData(e.currentTarget).get('email')))
  }
  return (
    <Page title={forgot.isSuccess ? t('Check your email') : t('Forgot your password?')}>
      {forgot.isSuccess ? (
        <p role="status">{t('If that email has an account, a link is on its way. It works for 30 minutes. Look in spam too.')}</p>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <p className="text-ink-2">{t("Type your email and we'll send you a link to choose a new one.")}</p>
          <Field label={t('Email')} name="email" type="email" inputMode="email" autoComplete="email" error={forgot.error?.fields.email} />
          <SendProblem error={forgot.error} />
          <Button type="submit" busy={forgot.isPending}>
            {t('Send the link')}
          </Button>
        </form>
      )}
      <p className="mt-4 text-center">
        <Link to="/signin" className="inline-block py-1 font-bold text-accent-text underline underline-offset-4">
          {t('Back to sign in')}
        </Link>
      </p>
    </Page>
  )
}

export function Reset() {
  const signIn = useSignIn()
  const navigate = useNavigate()
  // Taken out of the address so it isn't left in the history, but kept for this tab: reloading or changing language must not lose it.
  const [token] = useState(() => location.hash.slice(1) || (sessionStorage.getItem('reset') ?? ''))
  useEffect(() => {
    sessionStorage.setItem('reset', token)
    if (location.hash) history.replaceState(history.state, '', location.pathname)
  }, [])
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get('password'))
    signIn.mutate({ kind: 'reset', input: { token, password } }, {
      onSuccess: () => {
        sessionStorage.removeItem('reset')
        navigate('/', { replace: true })
      },
    })
  }
  const used = !token || signIn.error?.status === 404
  return (
    <Page title={t('Choose a new password')}>
      {used ? (
        <>
          <Problem>{t('This link has run out or was already used. Ask for a new one.')}</Problem>
          <Link to="/forgot" className={pill('primary', 'mt-4 w-full')}>
            {t('Send a new link')}
          </Link>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label={t('New password')} name="password" type="password" autoComplete="new-password" hint={t('At least 8 characters')} error={signIn.error?.fields.password} />
          <p className="text-ink-2">{t('Your other devices will be signed out.')}</p>
          <SendProblem error={signIn.error} />
          <Button type="submit" busy={signIn.isPending}>
            {t('Save and sign in')}
          </Button>
        </form>
      )}
    </Page>
  )
}
