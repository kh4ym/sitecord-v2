import { ChevronRight, HardHat, House, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { t } from '../lib/lang.ts'
import { useMyInspectorProfile } from '../lib/queries.ts'
import { Message, pill } from '../ui/basics.tsx'
import { Panel } from '../ui/Panel.tsx'

const ROW = 'flex min-h-16 w-full items-center gap-4 rounded-3xl px-4 py-3 text-start transition hover:bg-sunken'
const Words = ({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) => (
  <>
    <Icon size={24} aria-hidden className="shrink-0 text-accent-text" />
    <span className="min-w-0 flex-1 leading-snug">
      <span className="block font-extrabold">{title}</span>
      <span className="block text-ink-2">{hint}</span>
    </span>
    <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3 rtl:-scale-x-100" />
  </>
)

/** Shown until someone has a house. Everyone's account is the same; this only points them the right way. */
export function Welcome() {
  const { data: profile } = useMyInspectorProfile()
  const [joining, setJoining] = useState(false)
  if (profile?.listed)
    return (
      <Message title={t('You are listed as an inspector')} action={<Link to="/inspector" className={pill('plain')}>{t('Change your listing')}</Link>}>
        {t('When an owner asks you to inspect, it appears here.')}
      </Message>
    )
  return (
    <section aria-labelledby="why" className="glass rise p-3">
      <h2 id="why" className="px-4 pt-3 pb-2 text-lg font-extrabold">
        {t('What brings you here?')}
      </h2>
      <Link to="/new" className={ROW}>
        <Words icon={House} title={t("I'm building a house")} hint={t('Add it and invite your contractor.')} />
      </Link>
      <button type="button" onClick={() => setJoining(true)} className={ROW}>
        <Words icon={HardHat} title={t('I work on a house')} hint={t('Contractor, site supervisor, or family helping out.')} />
      </button>
      <Link to="/inspector" className={ROW}>
        <Words icon={ShieldCheck} title={t('I inspect houses')} hint={t('List yourself so owners can find you.')} />
      </Link>
      <Panel open={joining} onClose={() => setJoining(false)} title={t('Joining a house')}>
        <div className="flex flex-col gap-4">
          <div className="rounded-3xl bg-surface p-5 ring-1 ring-line">
            <h3 className="font-extrabold">{t('Ask the owner for your invite link')}</h3>
            <p className="mt-1 text-ink-2">{t('They find it in SiteCord under People. Open the link, and the house appears here once they say yes.')}</p>
          </div>
          <div className="rounded-3xl bg-surface p-5 ring-1 ring-line">
            <h3 className="font-extrabold">{t('Owner not on SiteCord yet?')}</h3>
            <p className="mt-1 text-ink-2">{t('Set the house up for them, then hand it over. You stay on as the contractor.')}</p>
            <Link to="/new?client=1" className={pill('plain', 'mt-4 w-full')}>
              {t("Set up a client's house")}
            </Link>
          </div>
        </div>
      </Panel>
    </section>
  )
}
