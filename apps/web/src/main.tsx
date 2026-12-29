import '@fontsource-variable/bodoni-moda/opsz.css'
import '@fontsource-variable/nunito/index.css'
import './styles.css'
import type { User } from '@sitecord/shared'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { restore } from './lib/keep.ts'
import { pageReady, playIntro } from './lib/intro.ts'
import { choseLang, getLang, setLang, t, useLang } from './lib/lang.ts'
import { api } from './lib/api.ts'
import { focusHeading, usePageFocus } from './lib/focus.ts'
import { openOutbox } from './lib/outbox.ts'
import { resumeAlerts, startWorker } from './lib/push.ts'
import { useLiveUpdates } from './lib/live.ts'
import { choseToLeave, queryClient, useMe } from './lib/queries.ts'
import { Build } from './pages/Build.tsx'
import { HouseHome } from './pages/HouseHome.tsx'
import { Invite } from './pages/Invite.tsx'
import { InspectorListing } from './pages/InspectorListing.tsx'
import { Money } from './pages/Money.tsx'
import { Forgot, Reset } from './pages/Passwords.tsx'
import { People } from './pages/People.tsx'
import { Requests } from './pages/Requests.tsx'
import { Houses } from './pages/Houses.tsx'
import { Details } from './pages/Details.tsx'
import { Landing } from './pages/Landing.tsx'
import { NewHouse } from './pages/NewHouse.tsx'
import { SignIn } from './pages/SignIn.tsx'
import { HouseShell, NotFound } from './Shell.tsx'
import { Backdrop } from './stage/Backdrop.tsx'
import { LoadError, pill } from './ui/basics.tsx'
import { OfflineNote } from './ui/Pending.tsx'
import { Toasts } from './ui/Toasts.tsx'

function App() {
  const { data: me, error, refetch } = useMe()
  const location = useLocation()
  useLiveUpdates(me?.id)
  const id = me?.id
  usePageFocus(id)
  useEffect(() => {
    openOutbox(id, queryClient)
    if (id) resumeAlerts(id)
  }, [id])
  // The language picked on this device wins; a new device starts in the one used before.
  const theirs = me?.language
  useEffect(() => {
    if (!theirs || theirs === getLang()) return
    if (choseLang()) api('/auth/me', { method: 'PATCH', body: { language: getLang() } }).then(() => queryClient.setQueryData(['me'], (old: User | null) => old && { ...old, language: getLang() }), () => {})
    else setLang(theirs)
  }, [theirs, id, getLang()])
  const loaded = me !== undefined || !!error
  useEffect(() => {
    if (!loaded) return
    pageReady()
    // Members go straight in next time, without the opening.
    if (id) localStorage.setItem('member', '1')
    else if (!error) localStorage.removeItem('member')
  }, [loaded, id])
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
    if (location.pathname === '/forgot') return <Forgot />
    if (location.pathname === '/reset') return <Reset />
    if (choseToLeave()) return <Navigate to="/" replace />
    return <Navigate to="/signin" replace state={{ from: location.pathname + location.search }} />
  }
  return (
    <Routes>
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/reset" element={<Reset />} />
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
        <Route path="build/:work" element={<Build />} />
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

/** A new language redraws every page, without disturbing the 3D scene or the page someone is on. */
function InLanguage() {
  const lang = useLang()
  const navigate = useNavigate()
  useEffect(() => startWorker(navigate), [])
  return (
    <div key={lang} className="contents">
      <a
        href="#page"
        onClick={(e) => {
          e.preventDefault()
          focusHeading()
        }}
        className={pill('dark', 'fixed! start-4 top-4 z-50 -translate-y-28 focus:translate-y-0')}
      >
        {t('Skip to the page')}
      </a>
      <App />
      <OfflineNote />
      <Toasts />
    </div>
  )
}

void playIntro()
await restore(queryClient)
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Backdrop />
        <InLanguage />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
