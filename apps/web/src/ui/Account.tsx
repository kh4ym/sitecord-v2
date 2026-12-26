import { Bell, Check, Download, HardHat, LogOut } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { getLang, setLang, t } from '../lib/lang.ts'
import { appleNotInstalled, turnOff, turnOn, useAlerts, useInstallOffer } from '../lib/push.ts'
import { useMe, useSignOut } from '../lib/queries.ts'
import { toggleTheme, useTheme } from '../lib/theme.ts'
import { useOutbox } from '../lib/outbox.ts'
import { Avatar, Button } from './basics.tsx'
import { Choice, Problem } from './controls.tsx'
import { Panel } from './Panel.tsx'

/** Everything about the person rather than the house: language, look, alerts and signing out. */
export function AccountButton() {
  const { data: me } = useMe()
  const [open, setOpen] = useState(false)
  if (!me) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('Your account')} title={t('Your account')} className="grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-sunken">
        <Avatar name={me.name} className="size-9" />
      </button>
      <Panel open={open} onClose={() => setOpen(false)} title={t('Your account')}>
        <Account close={() => setOpen(false)} />
      </Panel>
    </>
  )
}

function Account({ close }: { close: () => void }) {
  const { data: me } = useMe()
  const theme = useTheme()
  const signOut = useSignOut()
  const unsent = useOutbox().length
  return (
    <div className="flex flex-col gap-6">
      <div className="leading-snug">
        <p className="font-extrabold">{me?.name}</p>
        <p className="break-all text-ink-2" dir="ltr">
          <span className="block text-start">{me?.email}</span>
        </p>
      </div>
      <Choice label={getLang() === 'ur' ? 'زبان / Language' : 'Language / زبان'} value={getLang()} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو' }]} />
      <Choice label={t('Look')} value={theme} onChange={toggleTheme} options={[{ value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') }]} />
      <Alerts />
      <Install />
      <Link to="/inspector" onClick={close} className="flex min-h-12 items-center gap-3 font-bold text-accent-text">
        <HardHat size={20} aria-hidden /> {t('List yourself as an inspector')}
      </Link>
      {signOut.error && <Problem>{signOut.error.message}</Problem>}
      {unsent > 0 && <p className="text-ink-2">{t('Some of your work has not been sent yet. It stays on this phone and goes when you sign in again.')}</p>}
      <Button variant="plain" busy={signOut.isPending} onClick={() => signOut.mutate()}>
        <LogOut size={18} aria-hidden className="rtl:-scale-x-100" /> {t('Sign out')}
      </Button>
    </div>
  )
}

/** Alerts that arrive with the app closed. Also offered at the top of the notifications list. */
export function Alerts() {
  const { data: me } = useMe()
  const state = useAlerts()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setProblem(undefined)
    await work().catch((e: Error) => setProblem(e.name === 'ApiError' ? e.message : t("This browser didn't allow alerts. Try Chrome, or add SiteCord to your home screen.")))
    setBusy(false)
  }
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold">{t('Alerts')}</h3>
      {state === 'on' ? (
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-bold">
            <Check size={18} aria-hidden className="text-accent-text" /> {t('On for this device')}
          </p>
          <Button variant="quiet" busy={busy} onClick={() => run(turnOff)}>
            {t('Turn off')}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-ink-2">
            {state === 'blocked'
              ? t("Alerts are blocked for SiteCord. Allow them in your browser's settings for this site.")
              : state === 'install'
                ? t('To get alerts on an iPhone, first add SiteCord to your home screen, as shown below.')
                : state === 'unsupported'
                  ? t("This browser can't show alerts while SiteCord is closed.")
                  : t('Hear about it even when SiteCord is closed. Amounts are never shown in an alert.')}
          </p>
          {state === 'off' && (
            <Button className="mt-3 w-full" busy={busy} onClick={() => run(() => turnOn(me!.id))}>
              <Bell size={18} aria-hidden /> {t('Turn on alerts')}
            </Button>
          )}
        </>
      )}
      {problem && (
        <div className="mt-3">
          <Problem>{problem}</Problem>
        </div>
      )}
    </section>
  )
}

function Install() {
  const offer = useInstallOffer()
  if (!offer && !appleNotInstalled) return null
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold">{t('Keep SiteCord on your phone')}</h3>
      {offer ? (
        <Button variant="plain" className="w-full" onClick={() => offer.prompt()}>
          <Download size={18} aria-hidden /> {t('Add to home screen')}
        </Button>
      ) : (
        <p className="text-ink-2">{t('In Safari, tap Share, then Add to Home Screen. Open SiteCord from there.')}</p>
      )}
    </section>
  )
}
