import '@fontsource-variable/bodoni-moda/opsz.css'
import '@fontsource-variable/nunito/index.css'
import './styles.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { useLiveUpdates } from './lib/live.ts'
import { queryClient, useMe } from './lib/queries.ts'
import { Build } from './pages/Build.tsx'
import { HouseHome } from './pages/HouseHome.tsx'
import { Invite } from './pages/Invite.tsx'
import { InspectorListing } from './pages/InspectorListing.tsx'
import { Money } from './pages/Money.tsx'
import { People } from './pages/People.tsx'
import { Requests } from './pages/Requests.tsx'
import { Houses } from './pages/Houses.tsx'
import { Details } from './pages/Details.tsx'
import { Landing } from './pages/Landing.tsx'
import { NewHouse } from './pages/NewHouse.tsx'
import { SignIn } from './pages/SignIn.tsx'
import { HouseShell, NotFound } from './Shell.tsx'
import { Backdrop } from './stage/Backdrop.tsx'
import { LoadError } from './ui/basics.tsx'
import { Toasts } from './ui/Toasts.tsx'

function App() {
  const { data: me, error, refetch } = useMe()
  const location = useLocation()
  useLiveUpdates(me?.id)
  if (error && me === undefined)
    return (
      <main className="mx-auto max-w-xl p-6 pt-16">
        <LoadError error={error} retry={refetch} />
      </main>
    )
  if (me === undefined) return null
  // After signing in, people land on the page they originally opened.
  if (!me) {
    if (location.pathname === '/') return <Landing />
    if (location.pathname.startsWith('/i/')) return <Invite token={location.pathname.slice(3)} signedIn={false} />
    if (location.pathname === '/signin' || location.pathname === '/join') return <SignIn registering={location.pathname === '/join'} />
    return <Navigate to="/signin" replace state={{ from: location.pathname + location.search }} />
  }
  return (
    <Routes>
      {['/signin', '/join'].map((path) => (
        <Route key={path} path={path} element={<Navigate to={location.state?.from ?? '/'} replace />} />
      ))}
      <Route path="/" element={<Houses />} />
      <Route path="/new" element={<NewHouse />} />
      <Route path="/inspector" element={<InspectorListing />} />
      <Route path="/i/:token" element={<Invite token={location.pathname.slice(3)} signedIn />} />
      <Route path="/h/:houseId" element={<HouseShell />}>
        <Route index element={<HouseHome />} />
        <Route path="build" element={<Build />} />
        <Route path="money" element={<Money />} />
        <Route path="requests" element={<Requests />} />
        <Route path="people" element={<People />} />
        <Route path="details" element={<Details />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

// Panels light up under the cursor.
addEventListener(
  'pointermove',
  (e) => {
    const panel = (e.target as Element).closest?.<HTMLElement>('.glass')
    if (!panel || e.pointerType !== 'mouse') return
    const r = panel.getBoundingClientRect()
    panel.style.setProperty('--mx', `${e.clientX - r.left}px`)
    panel.style.setProperty('--my', `${e.clientY - r.top}px`)
  },
  { passive: true },
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Backdrop />
        <App />
        <Toasts />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
