import { t, tw } from '../lib/lang.ts'
import { stagesFor } from '@sitecord/shared'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useDemoPeople, useSignIn } from '../lib/queries.ts'
import { HAT, SAMPLE_HOUSE, SAMPLE_NOTES, setStage } from '../stage/store.ts'
import { Button, cn, pill } from '../ui/basics.tsx'
import { LangButton, NavPill, ThemeButton } from '../ui/Nav.tsx'

const SECTIONS = ['The house', 'The build', 'The money', 'The moment', 'The people', 'Begin'] as const
const FULL = SAMPLE_HOUSE.floors + 4

export function Landing() {
  const sections = useRef<(HTMLElement | null)[]>([])
  const [active, setActive] = useState(0)
  const [built, setBuilt] = useState(FULL)
  const [lifted, setLifted] = useState(true)
  const [role, setRole] = useState(1)
  const signIn = useSignIn()
  const { data: people } = useDemoPeople()
  const sample = () => signIn.mutate({ kind: 'demo', key: 'owner' })

  // Scrolling moves the camera: it rests while a section is read, then glides to the next.
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const y = scrollY
      const vh = innerHeight
      const tops = sections.current.map((s) => s!.offsetTop)
      let at = tops.length - 1
      for (let i = 0; i < tops.length - 1; i++) {
        if (y >= tops[i + 1]!) continue
        const from = tops[i]! + (sections.current[i]!.offsetHeight - vh) * 0.7
        const to = tops[i + 1]! - vh * 0.12
        at = i + Math.min(1, Math.max(0, (y - from) / Math.max(1, to - from)))
        break
      }
      setStage({ at })
      setActive(Math.round(at))
    }
    const queue = () => (frame ||= requestAnimationFrame(read))
    read()
    addEventListener('scroll', queue, { passive: true })
    addEventListener('resize', queue)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', queue)
      removeEventListener('resize', queue)
    }
  }, [])
  useEffect(() => {
    setStage({ shape: SAMPLE_HOUSE, highlight: false, notes: SAMPLE_NOTES.map((n) => ({ title: tw(n.title), body: n.body && tw(n.body) })), hats: [HAT.CONTRACTOR, HAT.OWNER, HAT.INSPECTOR], lifted, built: active === 1 ? built : FULL, picked: active === 4 ? role : null })
  }, [active, built, lifted, role])

  const go = (i: number) => {
    const s = sections.current[i]!
    scrollTo({ top: s.offsetTop + (s.offsetHeight - innerHeight) * 0.35, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const section = (i: number, children: ReactNode) => (
    <section ref={(el) => void (sections.current[i] = el)} aria-label={t(SECTIONS[i]!)} className={cn('act', i === SECTIONS.length - 1 ? 'min-h-svh' : 'min-h-[150svh]')}>
      <div className="sticky top-0 flex min-h-svh items-end px-5 pt-[40svh] pb-6 sm:px-8 lg:items-center lg:pt-24 lg:pb-12 lg:ps-[max(13rem,calc(50vw-24rem))]">
        <div className={cn('words w-full lg:w-[min(30rem,33vw)]', i > 0 && 'passage')}>{children}</div>
      </div>
    </section>
  )
  const stages = stagesFor(SAMPLE_HOUSE.floors)
  const stage = tw(built >= FULL ? 'Finished' : stages[Math.floor(built)]!)

  return (
    <>
      <NavPill>
        <LangButton />
        <ThemeButton className="max-sm:hidden" />
        <Link to="/signin" className={pill('dark', 'min-h-11 px-5')}>
          {t('Sign in')}
        </Link>
      </NavPill>

      <nav aria-label={t('Sections')} className="from-start fixed top-1/2 start-[max(2.5rem,calc(50vw-36rem))] z-20 hidden -translate-y-1/2 lg:block">
        <ul>
          {SECTIONS.map((name, i) => (
            <li key={name}>
              <button type="button" onClick={() => go(i)} aria-current={i === active || undefined} className={cn('group flex min-h-11 items-center gap-3 rounded-full pe-3 font-bold transition duration-500', i === active ? 'text-ink' : 'text-ink-3 hover:text-ink')}>
                <span aria-hidden className={cn('h-px transition-all duration-700 ease-out', i === active ? 'w-9 bg-accent-text' : 'w-4 bg-ink-3 group-hover:w-6')} />
                {t(name)}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <main id="page">
        {section(
          0,
          <>
            <h1 className="display rise text-[clamp(3.1rem,5.4vw,5.9rem)]">{t('Every brick, within sight')}</h1>
            <p className="rise mt-6 max-w-md text-lg text-ink-2" style={{ '--i': 1 } as CSSProperties}>
              {t('SiteCord follows your house as it goes up: the work, the money and the people, wherever you happen to live.')}
            </p>
            <div className="rise mt-8 flex flex-wrap gap-3" style={{ '--i': 2 } as CSSProperties}>
              <Link to="/join" className={pill('primary')}>
                {t('Start your record')}
              </Link>
              {!!people?.length && (
                <Button variant="plain" busy={signIn.isPending} onClick={sample}>
                  {t('Walk through a sample')}
                </Button>
              )}
            </div>
          </>,
        )}

        {section(
          1,
          <>
            <h2 className="display text-[clamp(2.6rem,4.1vw,4.4rem)]">{t('Lift the roof and look inside')}</h2>
            <div className="glass mt-7 p-6">
              <div className="flex items-end justify-between gap-4">
                <p className="figure text-6xl" aria-hidden>
                  {Math.round((built / FULL) * 100)}
                  <span className="text-3xl">%</span>
                </p>
                <p className="pb-1 font-bold">{stage}</p>
              </div>
              <label className="mt-3 block">
                <span className="sr-only">{t('How much of the house is built')}</span>
                <input
                  type="range"
                  className="range"
                  min={1}
                  max={FULL}
                  step={0.02}
                  value={built}
                  onChange={(e) => setBuilt(Number(e.target.value))}
                  aria-valuetext={`${Math.round((built / FULL) * 100)}%, ${stage}`}
                  style={{ '--fill': `${((built - 1) / (FULL - 1)) * 100}%` } as CSSProperties}
                />
              </label>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="text-ink-2">{t('Drag to build it yourself.')}</p>
                <Button variant="plain" aria-pressed={lifted} onClick={() => setLifted(!lifted)} className="min-h-11 px-5">
                  {lifted ? t('Close the floors') : t('Lift the floors')}
                </Button>
              </div>
            </div>
          </>,
        )}

        {section(
          2,
          <>
            <h2 className="display text-[clamp(2.6rem,4.1vw,4.4rem)]">{t('Every rupee leaves a receipt')}</h2>
            <p className="mt-5 max-w-md text-lg text-ink-2">{t('Your contractor adds a cost with a photo of the receipt. It counts only when you say yes.')}</p>
            <div className="glass mt-7 p-6">
              <p className="font-bold text-ink-2">{t('Spent on the sample house')}</p>
              <p className="figure mt-2 text-[clamp(3.4rem,6vw,5rem)]">
                65.6 <span className="text-3xl tracking-normal">{t('lakh rupees')}</span>
              </p>
              <p className="mt-3 text-ink-2">{t('of a budget of {#money}', { money: 1_79_00_000 * 100 })}</p>
            </div>
          </>,
        )}

        {section(
          3,
          <>
            <h2 className="display text-[clamp(2.6rem,4.1vw,4.4rem)]">{t('You know the moment it happens')}</h2>
            <p className="mt-5 max-w-md text-lg text-ink-2">{t('When something changes on site, SiteCord tells every person it concerns. No refreshing, no chasing, no “did you see my message”.')}</p>
          </>,
        )}

        {section(
          4,
          <>
            <h2 className="display text-[clamp(2.6rem,4.1vw,4.4rem)]">{t('Everyone sees what they should')}</h2>
            <div className="glass mt-5 p-2 sm:mt-7 sm:p-3" role="group" aria-label={t('Roles')}>
              {[
                [t('Contractor'), t('Posts photos from the site, and adds costs for the owner to approve.')],
                [t('Owner'), t('Sees everything and has the final word on money.')],
                [t('Independent inspector'), t('Checks the structure, and never sees the money.')],
              ].map(([name, text], i) => (
                <button key={name} type="button" aria-pressed={role === i} onClick={() => setRole(i)} className={cn('block w-full rounded-3xl px-4 py-3 text-start sm:px-5 sm:py-4 transition duration-500', role === i ? 'bg-surface ring-1 ring-line' : 'hover:bg-sunken')}>
                  <span className="block font-extrabold">{name}</span>
                  <span className="block leading-snug text-ink-2">{text}</span>
                </button>
              ))}
            </div>
          </>,
        )}

        {section(
          5,
          <>
            <h2 className="display text-[clamp(3.1rem,5.4vw,5.9rem)]">{t('It starts with a plot')}</h2>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/join" className={pill('primary')}>
                {t('Start your record')}
              </Link>
              <Link to="/signin" className={pill('plain')}>
                {t('Sign in')}
              </Link>
            </div>
          </>,
        )}
      </main>
    </>
  )
}
