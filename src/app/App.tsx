import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { Shell } from './components/Shell'
import { Spinner, ToastProvider } from './components/ui'
import { DEALER_ONLY_PATHS } from '../shared/access'
import { ApiError, useAuthStatus, useMe } from './lib/api'
import { Admin } from './pages/Admin'
import { Jupiter } from './pages/Jupiter'
import { Appointments } from './pages/Appointments'
import { AuctionBuys } from './pages/AuctionBuys'
import { Automations } from './pages/Automations'
import { Booking } from './pages/Booking'
import { Companies } from './pages/Companies'
import { CompanyDetail } from './pages/CompanyDetail'
import { ContactDetail } from './pages/ContactDetail'
import { Contacts } from './pages/Contacts'
import { Deals } from './pages/Deals'
import { Inbox } from './pages/Inbox'
import { Inventory } from './pages/Inventory'
import { Marketplace } from './pages/Marketplace'
import { Overview } from './pages/Overview'
import { Reviews } from './pages/Reviews'
import { Settings } from './pages/Settings'
import { Setup, SetupNeeded, SignIn } from './pages/SignIn'
import { Tasks } from './pages/Tasks'
import { ValueCalculator } from './pages/ValueCalculator'
import { WorkOrders } from './pages/WorkOrders'

const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
})

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <Spinner />
    </div>
  )
}

function Gate() {
  const status = useAuthStatus()
  const me = useMe()

  if (status.isLoading) return <Loading />
  if (status.error) return <SetupNeeded message={status.error.message} />
  const auth = status.data!

  // A fresh install has no admin yet: this page creates the first one.
  if (auth.setup) return <Setup />
  if (me.isLoading) return <Loading />
  if (me.error instanceof ApiError) {
    if (me.error.status === 401) return <SignIn status={auth} />
    if (me.error.status === 503) return <SetupNeeded message={me.error.message} />
  }
  if (me.error || !me.data) return <SetupNeeded message={me.error?.message ?? 'The server did not answer.'} />

  const isAdmin = me.data.user.role === 'admin'
  // The admin runs the platform, not a lot. Dealer-only screens stay closed
  // even when someone types the URL. The list comes from shared/access.ts, so
  // the nav, these routes and the search palette cannot drift apart.
  const dealerScreen: Record<(typeof DEALER_ONLY_PATHS)[number], ReactNode> = {
    '/inventory': <Inventory />,
    '/auctions': <AuctionBuys />,
    '/marketplace': <Marketplace />,
    '/jobs': <WorkOrders />,
  }

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="appointments" element={<Appointments />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="contacts" element={<Contacts />} />
        <Route path="contacts/:id" element={<ContactDetail />} />
        <Route path="deals" element={<Deals />} />
        {DEALER_ONLY_PATHS.map((path) => (
          <Route key={path} path={path.slice(1)} element={isAdmin ? <Navigate to="/" replace /> : dealerScreen[path]} />
        ))}
        <Route path="companies" element={<Companies />} />
        <Route path="companies/:id" element={<CompanyDetail />} />
        <Route path="automations" element={<Automations />} />
        <Route path="jupiter" element={<Jupiter />} />
        <Route path="ai" element={<Navigate to="/jupiter" replace />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="admin" element={isAdmin ? <Admin /> : <Navigate to="/" replace />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BrowserRouter>
          {/* Public: a dealer opens the calculator from a shared link, and a
              buyer opens the lot's booking page from another. */}
          <Routes>
            <Route path="calculator" element={<ValueCalculator />} />
            <Route path="book/:token" element={<Booking />} />
            <Route path="*" element={<Gate />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
