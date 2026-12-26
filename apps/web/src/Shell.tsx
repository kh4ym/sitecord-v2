import { can, type House } from '@sitecord/shared'
import { Box, ChevronsUpDown, House as HomeIcon, Inbox, LogOut, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router'
import { useHouse, useMe, useSignOut } from './lib/queries.ts'
import { Avatar, Button, LoadError, Skeleton, Wordmark, cn } from './ui/basics.tsx'
import { NotificationBell } from './ui/Notifications.tsx'

interface Place {
  to: string
  label: string
  icon: LucideIcon
}
/** The same five places on every screen size. Money is hidden from roles that can't see it. */
function placesFor(house: House): Place[] {
  return [
    { to: '', label: 'Home', icon: HomeIcon },
    { to: 'build', label: 'Build', icon: Box },
    ...(can(house.role, 'viewMoney', house) ? [{ to: 'money', label: 'Money', icon: Wallet }] : []),
    { to: 'requests', label: 'Requests', icon: Inbox },
    { to: 'people', label: 'People', icon: Users },
  ]
}

export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-canvas/90 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 backdrop-blur sm:px-6">
      <div className="min-w-0">{children}</div>
      <NotificationBell />
    </header>
  )
}

export function Account() {
  const { data: me } = useMe()
  const signOut = useSignOut()
  if (!me) return null
  return (
    <div className="flex items-center gap-3">
      <Avatar name={me.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{me.name}</p>
        <p className="truncate text-sm text-ink-3">{me.email}</p>
      </div>
      <button type="button" aria-label="Sign out" title="Sign out" disabled={signOut.isPending} onClick={() => signOut.mutate()} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-sunken">
        <LogOut size={18} />
      </button>
    </div>
  )
}

export const useCurrentHouse = () => useOutletContext<House>()

export function HouseShell() {
  const { houseId = '' } = useParams()
  const { data: house, error, refetch } = useHouse(houseId)
  if (error && !house)
    return (
      <main className="mx-auto max-w-xl p-6 pt-16">
        <LoadError error={error} retry={refetch} />
        <Link to="/" className="mt-4 inline-block font-bold text-accent">
          Back to your houses
        </Link>
      </main>
    )
  if (!house) return <Skeleton className="m-6 h-[70dvh]" />
  const base = `/h/${house.id}`
  const places = placesFor(house)
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line p-5 lg:flex">
        <Link to="/" className="self-start">
          <Wordmark />
        </Link>
        <HouseSwitch house={house} />
        <nav aria-label="House" className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {places.map((p) => (
            <NavLink
              key={p.to}
              to={p.to ? `${base}/${p.to}` : base}
              end={!p.to}
              className={({ isActive }) => cn('flex min-h-12 items-center gap-3 rounded-xl px-4 font-bold transition', isActive ? 'bg-ink text-white' : 'text-ink-2 hover:bg-sunken')}
            >
              <p.icon size={20} aria-hidden />
              {p.label}
            </NavLink>
          ))}
        </nav>
        <Account />
      </aside>

      <div className="min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-12">
        <TopBar>
          <div className="lg:hidden">
            <HouseSwitch house={house} />
          </div>
        </TopBar>
        <main className="mx-auto max-w-6xl px-4 sm:px-6">
          <Outlet context={house} />
        </main>
      </div>

      <nav aria-label="House" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {places.map((p) => (
          <NavLink
            key={p.to}
            to={p.to ? `${base}/${p.to}` : base}
            end={!p.to}
            className={({ isActive }) => cn('flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-bold', isActive ? 'text-accent' : 'text-ink-3')}
          >
            <p.icon size={22} aria-hidden />
            {p.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function HouseSwitch({ house }: { house: House }) {
  return (
    <Link to="/" aria-label={`${house.name}. Switch house`} className="flex min-h-11 items-center justify-between gap-2 rounded-xl font-bold lg:bg-white lg:px-4 lg:py-3 lg:ring-1 lg:ring-line lg:hover:ring-field">
      <span className="min-w-0">
        <span className="block truncate">{house.name}</span>
        <span className="block truncate text-sm font-medium text-ink-3">{house.city}</span>
      </span>
      <ChevronsUpDown size={18} aria-hidden className="shrink-0 text-ink-3" />
    </Link>
  )
}

export function NotFound() {
  return (
    <main className="mx-auto max-w-xl p-6 pt-16">
      <h1 className="text-2xl font-extrabold">This page doesn't exist</h1>
      <p className="mt-2 text-ink-2">The link may be old or mistyped.</p>
      <Link to="/" className="mt-4 inline-block">
        <Button tabIndex={-1}>Go to your houses</Button>
      </Link>
    </main>
  )
}
