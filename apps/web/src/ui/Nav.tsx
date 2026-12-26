import { Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { toggleTheme, useTheme } from '../lib/theme.ts'
import { Wordmark, cn } from './basics.tsx'

export function ThemeButton() {
  const theme = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button type="button" onClick={toggleTheme} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} className="grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-sunken">
      <Icon size={19} aria-hidden key={theme} className="rise" />
    </button>
  )
}

/** The floating bar at the top of every page. */
export function NavPill({ middle, children }: { middle?: ReactNode; children: ReactNode }) {
  return (
    <header className="glass pill fixed top-[calc(0.75rem+env(safe-area-inset-top))] left-1/2 z-30 flex h-15 w-[min(72rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-1 pr-2 pl-3 sm:gap-2 sm:pl-6">
      {/* Inside a house on a phone, the house name takes the place of the logo. */}
      <Link to="/" className={cn('min-h-11 items-center rounded-full', middle ? 'hidden sm:flex' : 'flex pl-3 sm:pl-0')}>
        <Wordmark />
      </Link>
      <div className="flex min-w-0 flex-1 items-center sm:justify-center">{middle}</div>
      {children}
    </header>
  )
}
