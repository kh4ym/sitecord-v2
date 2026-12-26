import { Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { setLang, t, useLang } from '../lib/lang.ts'
import { toggleTheme, useTheme } from '../lib/theme.ts'
import { Wordmark, cn } from './basics.tsx'

/** Shows the other language in its own letters, so whoever needs it can find it. */
export function LangButton() {
  const urdu = useLang() === 'ur'
  return (
    <button type="button" lang={urdu ? 'en' : 'ur'} onClick={() => setLang(urdu ? 'en' : 'ur')} className="min-h-11 min-w-11 shrink-0 rounded-full px-3 font-bold transition hover:bg-sunken">
      {urdu ? 'English' : 'اردو'}
    </button>
  )
}

export function ThemeButton({ className }: { className?: string }) {
  const theme = useTheme()
  const label = theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme')
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button type="button" onClick={toggleTheme} aria-label={label} title={label} className={cn('grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-sunken', className)}>
      <Icon size={19} aria-hidden key={theme} className="rise" />
    </button>
  )
}

/** The floating bar at the top of every page. */
export function NavPill({ middle, children }: { middle?: ReactNode; children: ReactNode }) {
  return (
    <header className="from-end glass pill fixed top-[calc(0.75rem+env(safe-area-inset-top))] left-1/2 z-30 flex h-15 w-[min(72rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-1 pe-2 ps-3 sm:gap-2 sm:ps-6">
      {/* Inside a house on a phone, the house name takes the place of the logo. */}
      <Link to="/" className={cn('min-h-11 items-center rounded-full', middle ? 'hidden sm:flex' : 'flex ps-3 sm:ps-0')}>
        <Wordmark />
      </Link>
      <div className="flex min-w-0 flex-1 items-center sm:justify-center">{middle}</div>
      {children}
    </header>
  )
}
