import {
  Bot,
  Building2,
  Calculator,
  CalendarClock,
  Car,
  CheckSquare,
  ClipboardList,
  Gavel,
  Handshake,
  LayoutGrid,
  Menu as MenuIcon,
  MessageSquare,
  Search,
  Settings,
  Shield,
  Star,
  Store,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'

import { isCrmOnly, isDealerOnly } from '../../shared/access'
import { useMe } from '../lib/api'
import { cx } from '../lib/cx'
import { CommandPalette } from './CommandPalette'
import { Avatar } from './ui'

const sections = [
  {
    title: 'Today',
    links: [
      { to: '/', label: 'Dashboard', icon: LayoutGrid, end: true },
      { to: '/inbox', label: 'Inbox', icon: MessageSquare },
      { to: '/appointments', label: 'Appointments', icon: CalendarClock },
      { to: '/tasks', label: 'Tasks', icon: CheckSquare },
    ],
  },
  {
    title: 'Sales',
    links: [
      { to: '/contacts', label: 'Leads', icon: Users },
      { to: '/deals', label: 'Pipeline', icon: Handshake },
      { to: '/inventory', label: 'Inventory', icon: Car },
      { to: '/auctions', label: 'Auction buys', icon: Gavel },
      { to: '/companies', label: 'Accounts', icon: Building2 },
    ],
  },
  {
    title: 'Marketplace',
    links: [
      { to: '/marketplace', label: 'Vendors', icon: Store },
      { to: '/jobs', label: 'Work orders', icon: ClipboardList },
    ],
  },
  {
    title: 'Growth',
    links: [
      { to: '/jupiter', label: 'Jupiter', icon: Bot },
      { to: '/automations', label: 'Automations', icon: Zap },
      { to: '/reviews', label: 'Reviews', icon: Star },
    ],
  },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex h-9 items-center gap-2.5 rounded-control px-2.5 text-[13.5px] font-medium transition-colors',
    isActive ? 'bg-surface text-fg shadow-card' : 'text-muted hover:bg-raised/60 hover:text-fg',
  )

export function Shell() {
  const { data: me } = useMe()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const crmOnly = isCrmOnly(me?.user.role)
  const roleBadge = me?.user.role === 'admin' ? 'ADMIN' : me?.user.role === 'demo' ? 'DEMO' : 'DEALER'
  const visibleSections = sections
    .map((section) => ({ ...section, links: section.links.filter((link) => !crmOnly || !isDealerOnly(link.to)) }))
    .filter((section) => section.links.length > 0)

  useEffect(() => setMobileOpen(false), [location.pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  const sidebar = (
    <div className="flex h-full flex-col px-3 py-3">
      <div className="flex h-10 items-center gap-2.5 px-2">
        <span className="grid size-7 place-items-center rounded-[9px] bg-fg text-white">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 16v-2.5L6 8h12l2 5.5V16" />
            <path d="M4 16h16v2.5h-2.5V16M6.5 16v2.5H4" />
            <circle cx="7.5" cy="13.5" r="1" />
            <circle cx="16.5" cy="13.5" r="1" />
          </svg>
        </span>
        <span className="truncate text-[14px] font-semibold tracking-tight">Pitlane CRM</span>
        <span className="ml-auto rounded-[6px] bg-surface-2 px-1.5 py-0.5 text-[10.5px] font-medium text-muted">
          {roleBadge}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="mt-3 flex h-9 items-center gap-2 rounded-control border border-line-strong bg-surface px-2.5 text-[13px] text-muted shadow-[0_1px_1px_rgb(20_20_24/0.04)] transition-colors hover:bg-surface-2"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded-[6px] border border-line bg-bg px-1.5 py-0.5 font-sans text-[11px] text-faint">{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </button>

      <nav className="scrollbar-thin mt-4 flex flex-1 flex-col gap-4 overflow-y-auto">
        {visibleSections.map((section) => (
          <div key={section.title}>
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">{section.title}</p>
            <div className="flex flex-col gap-0.5">
              {section.links.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={linkClass}>
                  <Icon className="size-4" />
                  {label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}

        {!crmOnly && (
          <div>
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">Tools</p>
            <a href="/calculator" className={linkClass({ isActive: false })}>
              <Calculator className="size-4" />
              Value calculator
            </a>
          </div>
        )}
      </nav>

      <div className="mt-3 flex flex-col gap-0.5">
        {me?.user.role === 'admin' && (
          <NavLink to="/admin" className={linkClass}>
            <Shield className="size-4" />
            Admin
          </NavLink>
        )}
        <NavLink to="/settings" className={linkClass}>
          <Settings className="size-4" />
          Settings
        </NavLink>
        {me && (
          <NavLink to="/settings" className="mt-1 flex items-center gap-2.5 rounded-control px-2 py-2 transition-colors hover:bg-raised/60">
            <Avatar name={me.user.name ?? me.user.email ?? 'You'} hue={210} src={me.user.picture} size={28} />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">{me.user.name ?? 'Signed in'}</span>
              {me.user.email && <span className="block truncate text-[11.5px] text-faint">{me.user.email}</span>}
            </span>
          </NavLink>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      <a
        href="#main"
        className="sr-only rounded-control bg-fg px-3 py-2 text-[13px] font-medium text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70]"
      >
        Skip to main content
      </a>
      <aside className="hidden w-[236px] shrink-0 lg:block">{sidebar}</aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-bg/90 px-3 backdrop-blur lg:hidden">
        <button type="button" aria-label="Open menu" aria-expanded={mobileOpen} aria-controls="mobile-menu" onClick={() => setMobileOpen(true)} className="grid size-9 place-items-center rounded-control">
          <MenuIcon className="size-5" />
        </button>
        <span className="text-[14px] font-semibold">Pitlane CRM</span>
        <button type="button" aria-label="Search" onClick={() => setPaletteOpen(true)} className="grid size-9 place-items-center rounded-control">
          <Search className="size-5" />
        </button>
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-fg/20" />
          <aside id="mobile-menu" aria-label="Main menu" className="absolute inset-y-0 left-0 w-[280px] bg-bg shadow-dialog" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Close menu" onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 grid size-9 place-items-center rounded-control">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 pt-12 focus:outline-none lg:p-2 lg:pl-0 lg:pt-2">
        <div className="scrollbar-thin h-full overflow-y-auto bg-surface lg:rounded-card lg:border lg:border-line">
          <Outlet />
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
