import { can, type House } from '@sitecord/shared'
import { Box, ChevronsUpDown, House as HomeIcon, Inbox, LogOut, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router'
import { ApiError } from './lib/api.ts'
import { useHouse, useMe, useSignOut } from './lib/queries.ts'
import { Avatar, LoadError, Skeleton, cn, pill } from './ui/basics.tsx'
import { NavPill, ThemeButton } from './ui/Nav.tsx'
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
    ...(can(house.role, 'viewMoney') ? [{ to: 'money', label: 'Money', icon: Wallet }] : []),
    { to: 'requests', label: 'Requests', icon: Inbox },
    { to: 'people', label: 'People', icon: Users },
  ]
}

export function AppNav({ middle }: { middle?: ReactNode }) {
  const { data: me } = useMe()
  const signOut = useSignOut()
  return (
    <NavPill middle={middle}>
      <ThemeButton />
      <NotificationBell />
      <button type="button" aria-label={`Sign out ${me?.name ?? ''}`} title="Sign out" disabled={signOut.isPending} onClick={() => signOut.mutate()} className="grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-sunken">
        <LogOut size={18} aria-hidden />
      </button>
      {me && <Avatar name={me.name} className="hidden sm:grid" />}
    </NavPill>
  )
}

/** Words on the left with the 3D scene to their right, or above them on narrow screens. */
export function Column({ children, wide, tight }: { children: ReactNode; wide?: boolean; tight?: boolean }) {
  return <main className={cn(tight ? 'pt-[42svh]' : 'pt-[48svh]', 'px-4 pb-32 sm:px-8 lg:flex lg:min-h-svh lg:flex-col lg:justify-center lg:pt-28 lg:pb-16', wide ? 'lg:max-w-[46vw] lg:pl-[max(2.5rem,calc(50vw-36rem))]' : 'lg:ml-[max(13rem,calc(50vw-24rem))] lg:w-[min(27rem,36vw)] lg:px-0')}>{children}</main>
}

export const useCurrentHouse = () => useOutletContext<House>()

export function HouseShell() {
  const { houseId = '' } = useParams()
  const { data: house, error, refetch } = useHouse(houseId)
  if (error && (!house || (error instanceof ApiError && error.status === 404)))
    return (
      <>
        <AppNav />
        <Column wide>
          <LoadError error={error} retry={refetch} />
          <Link to="/" className={pill('quiet', 'mt-4 self-start')}>
            Back to your houses
          </Link>
        </Column>
      </>
    )
  if (!house)
    return (
      <>
        <AppNav />
        <Column wide>
          <Skeleton className="h-72" />
        </Column>
      </>
    )
  const base = `/h/${house.id}`
  const places = placesFor(house)
  return (
    <>
      <AppNav
        middle={
          <Link to="/" aria-label={`${house.name}. Switch house`} className="flex min-h-11 min-w-0 items-center gap-2 rounded-full px-3 font-bold transition hover:bg-sunken sm:px-4">
            <span className="truncate">{house.name}</span>
            <ChevronsUpDown size={16} aria-hidden className="shrink-0 text-ink-3" />
          </Link>
        }
      />
      <nav aria-label="House" className="fixed top-1/2 left-[max(2.5rem,calc(50vw-36rem))] z-20 hidden -translate-y-1/2 lg:block">
        <ul className="flex flex-col">
          {places.map((p) => (
            <li key={p.to}>
              <NavLink to={p.to ? `${base}/${p.to}` : base} end={!p.to} className={({ isActive }) => cn('group flex min-h-11 items-center gap-3 rounded-full pr-4 font-bold transition duration-500', isActive ? 'text-ink' : 'text-ink-3 hover:text-ink')}>
                {({ isActive }) => (
                  <>
                    <span aria-hidden className={cn('h-px transition-all duration-700 ease-out', isActive ? 'w-9 bg-accent-text' : 'w-4 bg-ink-3 group-hover:w-6')} />
                    {p.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet context={house} />
      <nav aria-label="House" className="glass pill fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 p-1.5 lg:hidden">
        {places.map((p) => (
          <NavLink key={p.to} to={p.to ? `${base}/${p.to}` : base} end={!p.to} className={({ isActive }) => cn('flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-bold transition duration-500', isActive ? 'bg-solid text-on-solid' : 'text-ink-2')}>
            <p.icon size={20} aria-hidden />
            {p.label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}

export function NotFound() {
  return (
    <>
      <AppNav />
      <Column wide>
        <h1 className="display text-5xl">This page doesn't exist</h1>
        <p className="mt-4 text-ink-2">The link may be old or mistyped.</p>
        <Link to="/" className={pill('primary', 'mt-6 self-start')}>
          Go to your houses
        </Link>
      </Column>
    </>
  )
}
