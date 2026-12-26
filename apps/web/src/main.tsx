import '@fontsource-variable/manrope/index.css'
import '@fontsource-variable/unbounded/index.css'
import './styles.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { useLiveUpdates } from './lib/live.ts'
import { queryClient, useMe } from './lib/queries.ts'
import { HouseHome, People, Upcoming } from './pages/house.tsx'
import { Houses } from './pages/Houses.tsx'
import { SignIn } from './pages/SignIn.tsx'
import { HouseShell, NotFound } from './Shell.tsx'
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
  if (!me) return location.pathname === '/signin' ? <SignIn /> : <Navigate to="/signin" replace state={{ from: location.pathname }} />
  return (
    <Routes>
      <Route path="/signin" element={<Navigate to={location.state?.from ?? '/'} replace />} />
      <Route path="/" element={<Houses />} />
      <Route path="/h/:houseId" element={<HouseShell />}>
        <Route index element={<HouseHome />} />
        <Route path="build" element={<Upcoming title="Build">Stages, daily reports, photos and inspections will share one timeline here.</Upcoming>} />
        <Route path="money" element={<Upcoming title="Money">Budget, purchases, payments and materials will live here.</Upcoming>} />
        <Route path="requests" element={<Upcoming title="Requests">Every question, change, approval and inspection request will arrive in this one inbox.</Upcoming>} />
        <Route path="people" element={<People />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <Toasts />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
