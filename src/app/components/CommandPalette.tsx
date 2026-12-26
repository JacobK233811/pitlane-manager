import { AnimatePresence, motion } from 'motion/react'
import { CalendarClock, Car, Gavel, Handshake, MessageSquare, Search, Store, Users, Wrench } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { isCrmOnly, isDealerOnly } from '../../shared/access'
import { useMe, useSearch } from '../lib/api'
import { cx } from '../lib/cx'
import { moneyCompact } from '../lib/format'
import { Avatar, CompanyMark } from './ui'

type Item = { key: string; label: string; detail?: string; to: string; icon: React.ReactNode }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const { data } = useSearch(q)
  const crmOnly = isCrmOnly(useMe().data?.user.role)

  useEffect(() => {
    if (!open) {
      setQ('')
      setActive(0)
    }
  }, [open])

  // Escape closes the palette even when the focus is not in the search box.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const items = useMemo<Item[]>(() => {
    if (!data) return []
    return [
      ...data.contacts.map((c) => ({
        key: `c-${c.id}`,
        label: c.name,
        detail: c.phone ?? c.email ?? undefined,
        to: `/contacts/${c.id}`,
        icon: <Avatar name={c.name} hue={c.hue} size={24} />,
      })),
      ...data.vehicles.map((v) => ({
        key: `v-${v.id}`,
        label: v.label,
        detail: v.stockNo,
        to: '/inventory',
        icon: (
          <span className="grid size-6 place-items-center rounded-[8px] bg-surface-2 text-muted">
            <Car className="size-3.5" />
          </span>
        ),
      })),
      ...data.deals.map((d) => ({
        key: `d-${d.id}`,
        label: d.title,
        detail: moneyCompact(d.value),
        to: `/deals?deal=${d.id}`,
        icon: (
          <span className="grid size-6 place-items-center rounded-[8px] bg-surface-2 text-muted">
            <Handshake className="size-3.5" />
          </span>
        ),
      })),
      ...data.vendors.map((v) => ({
        key: `ve-${v.id}`,
        label: v.name,
        detail: v.business,
        to: '/marketplace',
        icon: (
          <span className="grid size-6 place-items-center rounded-[8px] bg-surface-2 text-muted">
            <Wrench className="size-3.5" />
          </span>
        ),
      })),
      ...data.companies.map((c) => ({
        key: `co-${c.id}`,
        label: c.name,
        detail: c.domain ?? undefined,
        to: `/companies/${c.id}`,
        icon: <CompanyMark name={c.name} hue={c.hue} size={24} />,
      })),
    ]
  }, [data])

  const shortcuts: Item[] = [
    { key: 's-inbox', label: 'Go to inbox', to: '/inbox', icon: <MessageSquare className="size-4 text-muted" /> },
    { key: 's-leads', label: 'Go to leads', to: '/contacts', icon: <Users className="size-4 text-muted" /> },
    { key: 's-inventory', label: 'Go to inventory', to: '/inventory', icon: <Car className="size-4 text-muted" /> },
    { key: 's-appointments', label: 'Go to appointments', to: '/appointments', icon: <CalendarClock className="size-4 text-muted" /> },
    { key: 's-marketplace', label: 'Go to marketplace', to: '/marketplace', icon: <Store className="size-4 text-muted" /> },
    { key: 's-auctions', label: 'Go to auction buys', to: '/auctions', icon: <Gavel className="size-4 text-muted" /> },
  ]
  // The admin has no dealer screens, so a shortcut or a result there would bounce back.
  const list = (q.trim() ? items : shortcuts).filter((item) => !crmOnly || !isDealerOnly(item.to))

  useEffect(() => setActive(0), [q, list.length])

  function go(item: Item) {
    onClose()
    navigate(item.to)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-fg/25 px-4 pt-[12vh] backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="w-full max-w-[560px] overflow-hidden rounded-dialog bg-surface shadow-dialog"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex h-12 items-center gap-3 border-b border-line px-4">
              <Search className="size-4 text-faint" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => Math.min(a + 1, list.length - 1)))
                  if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => Math.max(a - 1, 0)))
                  if (e.key === 'Enter' && list[active]) go(list[active])
                  if (e.key === 'Escape') onClose()
                }}
                placeholder={crmOnly ? 'Search leads and deals' : 'Search leads, vehicles and deals'}
                aria-label={crmOnly ? 'Search leads and deals' : 'Search leads, vehicles and deals'}
                className="h-full flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
              />
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-1.5">
              {list.length === 0 && <li className="px-3 py-8 text-center text-[13.5px] text-muted">Nothing matches “{q}”</li>}
              {list.map((item, i) => (
                <li key={item.key}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(item)}
                    className={cx('flex h-10 w-full items-center gap-3 rounded-control px-2.5 text-left', i === active && 'bg-surface-2')}
                  >
                    {item.icon}
                    <span className="min-w-0 flex-1 truncate text-[13.5px]">{item.label}</span>
                    {item.detail && <span className="truncate text-[12.5px] text-faint">{item.detail}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
