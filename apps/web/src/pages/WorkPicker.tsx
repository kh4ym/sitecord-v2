import { TRADES, TRADE_LABELS, WORKS, WORK_LABELS, type Skill, type Trade } from '@sitecord/shared'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { t, tw } from '../lib/lang.ts'
import { TRADE_ICONS } from '../lib/trades.ts'
import { Button, cn } from '../ui/basics.tsx'

export interface Chosen {
  trade: Trade
  scopes: Skill[] | null
}
const CARD = 'flex w-full items-center gap-4 rounded-3xl bg-surface p-4 text-start ring-1 ring-line transition hover:ring-field'

/** What a contractor does: one trade, the whole house, or a part of it chosen from a list. */
export function WorkPicker({ start, busy, done, onPick }: { start?: Chosen; busy: boolean; /** What the last button says. */ done: string; onPick: (c: Chosen) => void }) {
  const [step, setStep] = useState<'trade' | 'much' | 'custom'>('trade')
  const [picked, setPicked] = useState<Skill[]>(start?.scopes ?? [...WORKS])
  const rest = WORKS.filter((w) => !picked.includes(w))
  const back = (to: typeof step) => (
    <Button variant="quiet" className="self-start px-4!" onClick={() => setStep(to)}>
      <ArrowLeft size={18} aria-hidden className="rtl:-scale-x-100" /> {t('Back')}
    </Button>
  )
  if (step === 'trade')
    return (
      <div className="flex flex-col gap-2">
        <p className="mb-1 px-1 font-bold">{t('What kind of work?')}</p>
        {TRADES.map((trade) => {
          const Icon = TRADE_ICONS[trade]
          return (
            <button key={trade} type="button" disabled={busy} aria-pressed={start ? start.trade === trade : undefined} onClick={() => (trade === 'OVERALL' ? setStep('much') : onPick({ trade, scopes: null }))} className={cn(CARD, 'min-h-14 py-3! font-extrabold', start?.trade === trade && 'ring-2 ring-accent')}>
              <Icon size={22} aria-hidden className="shrink-0 text-accent-text" />
              {tw(TRADE_LABELS[trade])}
            </button>
          )
        })}
      </div>
    )
  if (step === 'much')
    return (
      <div className="flex flex-col gap-3">
        <p className="px-1 font-bold">{t('How much will they do?')}</p>
        <button type="button" disabled={busy} onClick={() => onPick({ trade: 'OVERALL', scopes: null })} className={CARD}>
          <span className="leading-snug">
            <span className="block font-extrabold">{t('Everything')}</span>
            <span className="block text-ink-2">{t('They look after the whole house.')}</span>
          </span>
        </button>
        <button type="button" disabled={busy} onClick={() => setStep('custom')} className={CARD}>
          <span className="leading-snug">
            <span className="block font-extrabold">{t('Custom')}</span>
            <span className="block text-ink-2">{t('Choose their work. You arrange the rest.')}</span>
          </span>
        </button>
        {back('trade')}
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-2 px-1 font-bold">{t('Tick what they will do')}</legend>
        <div className="flex flex-col gap-1">
          {WORKS.map((w) => {
            const Icon = TRADE_ICONS[w]
            return (
              <label key={w} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-full px-4 transition hover:bg-sunken">
                <Icon size={20} aria-hidden className="shrink-0 text-accent-text" />
                <span className="flex-1 font-bold">{tw(WORK_LABELS[w])}</span>
                <input type="checkbox" className="size-5 accent-accent" checked={picked.includes(w)} onChange={() => setPicked(picked.includes(w) ? picked.filter((x) => x !== w) : [...picked, w])} />
              </label>
            )
          })}
        </div>
      </fieldset>
      <p role="status" className="px-1 text-ink-2">
        {!picked.length ? t('Choose at least one kind of work') : rest.length > 0 && t('You arrange: {$work}', { work: rest.map((w) => WORK_LABELS[w]) })}
      </p>
      <Button busy={busy} disabled={!picked.length} onClick={() => onPick({ trade: 'OVERALL', scopes: rest.length ? picked : null })}>
        {done}
      </Button>
      {back('much')}
    </div>
  )
}
