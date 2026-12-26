import { CalendarClock, Car, Gavel, MoreHorizontal, Pencil, Percent, Plus, Trash2, Wallet } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  Drawer,
  EmptyState,
  Field,
  Input,
  Menu,
  PageHeader,
  Select,
  Skeleton,
  useFieldId,
  useToast,
} from '../components/ui'
import { api, useApiMutation, useAuctionPurchases, useVehicles } from '../lib/api'
import { cx } from '../lib/cx'
import { money, moneyExact, shortDate } from '../lib/format'
import { isActivateKey } from '../lib/keyboard'
import { amortization, monthlyPayment, paymentsDue } from '../../shared/loan'
import type { AuctionPurchase } from '../../shared/types'

const pad = (n: number) => String(n).padStart(2, '0')
const isoToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const isoInDays = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

type Filter = 'all' | 'financed' | 'cash'

export function AuctionBuys() {
  const { data, isLoading } = useAuctionPurchases()
  const [filter, setFilter] = useState<Filter>('all')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<AuctionPurchase | null>(null)
  const [deleting, setDeleting] = useState<AuctionPurchase | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const toast = useToast()

  const items = data?.items ?? []
  const shown = items.filter((purchase) => {
    if (filter === 'financed') return purchase.financed
    if (filter === 'cash') return !purchase.financed
    return true
  })

  const financed = items.filter((purchase) => purchase.financed)
  const amountFinanced = financed.reduce((sum, purchase) => sum + purchase.amountFinanced, 0)
  const monthly = financed.reduce((sum, purchase) => sum + (purchase.monthlyPayment ?? 0), 0)
  const open = items.find((purchase) => purchase.id === openId) ?? null

  const remove = useApiMutation((id: string) => api(`/auction-purchases/${id}`, { method: 'DELETE' }), ['auctions', 'vehicles'], {
    onSuccess: () => {
      toast('Auction purchase deleted')
      setDeleting(null)
      setOpenId(null)
    },
  })

  const counts: Record<Filter, number> = { all: items.length, financed: financed.length, cash: items.length - financed.length }
  const kpis = [
    { label: 'Auction buys', value: String(items.length), hint: 'cars bought at auction', icon: <Gavel /> },
    { label: 'Financed', value: String(financed.length), hint: 'with a floorplan loan', icon: <Percent /> },
    { label: 'Amount financed', value: money(amountFinanced), hint: 'before interest', icon: <Wallet /> },
    { label: 'Monthly payments', value: money(monthly), hint: financed.length === 1 ? 'across 1 loan' : `across ${financed.length} loans`, icon: <CalendarClock /> },
  ]

  return (
    <div className="mx-auto max-w-[1300px] p-5 sm:p-8">
      <PageHeader
        title="Auction buys"
        subtitle="Cars bought at auction, the ones that were financed, and their payment schedule."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus />
            Add purchase
          </Button>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-card" />)
          : kpis.map((kpi) => (
              <Card key={kpi.label} className="flex h-[104px] flex-col justify-between p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] text-muted">{kpi.label}</p>
                  <span className="text-faint [&_svg]:size-4">{kpi.icon}</span>
                </div>
                <div>
                  <p className="text-[24px] font-semibold tabular-nums tracking-[-0.02em]">{kpi.value}</p>
                  <p className="mt-0.5 truncate text-[12px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'financed', label: 'Financed' },
            { key: 'cash', label: 'Paid in full' },
          ] as { key: Filter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={cx(
              'inline-flex h-8 items-center gap-2 rounded-control px-3 text-[13px] font-medium transition-colors',
              filter === tab.key ? 'bg-fg text-white' : 'border border-line-strong bg-surface text-muted hover:text-fg',
            )}
          >
            {tab.label}
            <span className={cx('tabular-nums', filter === tab.key ? 'text-white/60' : 'text-faint')}>{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 overflow-hidden rounded-card border border-line">
        <table className="w-full table-fixed text-left text-[13.5px]">
          <thead>
            <tr className="h-10 border-b border-line bg-bg/60 text-[12.5px] text-muted">
              <th className="px-4 font-medium">Vehicle</th>
              <th className="hidden w-[16%] px-4 font-medium md:table-cell">Auction</th>
              <th className="hidden w-[10%] px-4 font-medium lg:table-cell">Bought</th>
              <th className="w-[11%] px-4 text-right font-medium">Price</th>
              <th className="hidden w-[12%] px-4 text-right font-medium sm:table-cell">Financed</th>
              <th className="w-[13%] px-4 text-right font-medium">Monthly</th>
              <th className="hidden w-[14%] px-4 font-medium xl:table-cell">Loan</th>
              <th className="w-10 px-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="h-14">
                  <td className="px-4" colSpan={8}>
                    <Skeleton className="h-5 w-2/3" />
                  </td>
                </tr>
              ))}
            {shown.map((purchase) => {
              const loan = purchase.financed && purchase.startDate && purchase.termMonths > 0
                ? amortization({
                    principal: purchase.amountFinanced,
                    annualRate: purchase.annualRate,
                    months: purchase.termMonths,
                    startDate: purchase.startDate,
                  })
                : null
              const paid = loan ? paymentsDue(loan.rows, isoToday()) : 0
              const progress = loan ? Math.min(100, Math.round((paid / loan.rows.length) * 100)) : 100
              return (
                <tr
                  key={purchase.id}
                  tabIndex={0}
                  aria-label={`Open auction buy ${purchase.vehicleLabel ?? purchase.title}`}
                  onClick={() => setOpenId(purchase.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || !isActivateKey(e.key)) return
                    e.preventDefault()
                    setOpenId(purchase.id)
                  }}
                  className="h-16 cursor-pointer transition-colors hover:bg-surface-2/60 focus-visible:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                >
                  <td className="px-4">
                    <p className="truncate font-medium">{purchase.vehicleLabel ?? purchase.title}</p>
                    <p className="truncate text-[12px] text-faint">
                      {purchase.lotNo ? `Lot ${purchase.lotNo}` : purchase.lender ?? 'No lot number'}
                    </p>
                  </td>
                  <td className="hidden truncate px-4 text-muted md:table-cell">{purchase.auction ?? '—'}</td>
                  <td className="hidden px-4 tabular-nums text-muted lg:table-cell">{shortDate(purchase.purchaseDate)}</td>
                  <td className="px-4 text-right font-medium tabular-nums">{money(purchase.price)}</td>
                  <td className="hidden px-4 text-right tabular-nums sm:table-cell">
                    {purchase.financed ? money(purchase.amountFinanced) : <span className="text-faint">—</span>}
                  </td>
                  <td className="px-4 text-right tabular-nums">
                    {purchase.monthlyPayment === null ? (
                      <Badge tone="neutral">Cash</Badge>
                    ) : (
                      <>
                        <span className="font-medium">{money(purchase.monthlyPayment)}</span>
                        <span className="block text-[11.5px] text-faint">{purchase.termMonths} mo</span>
                      </>
                    )}
                  </td>
                  <td className="hidden px-4 xl:table-cell">
                    {loan ? (
                      <>
                        <div className="flex items-center justify-between text-[11.5px] text-faint">
                          <span className="tabular-nums">{paid}/{loan.rows.length} paid</span>
                          <span className="tabular-nums">{progress}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <div
                            className={cx('h-full rounded-full', progress >= 100 ? 'bg-success' : 'bg-accent')}
                            style={{ width: `${Math.max(4, progress)}%` }}
                          />
                        </div>
                      </>
                    ) : (
                      <span className="text-[12px] text-faint">Paid in full</span>
                    )}
                  </td>
                  <td className="px-2" onClick={(event) => event.stopPropagation()}>
                    <Menu
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${purchase.title}`}>
                          <MoreHorizontal />
                        </Button>
                      }
                      items={[
                        { label: 'Amortization schedule', icon: <CalendarClock />, onSelect: () => setOpenId(purchase.id) },
                        { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(purchase) },
                        { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(purchase) },
                      ]}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!isLoading && shown.length === 0 && (
          <EmptyState
            icon={<Gavel />}
            title={filter === 'all' ? 'No auction buys yet' : 'Nothing in this filter'}
            description={
              filter === 'cash'
                ? 'Add a purchase without a loan and it shows here.'
                : 'Add a car you bought at auction. If it was financed, add the loan terms and the schedule is built for you.'
            }
            action={
              filter !== 'cash' ? (
                <Button variant="primary" onClick={() => setCreating(true)}>
                  <Plus />
                  Add purchase
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      <PurchaseDrawer
        purchase={open}
        onClose={() => setOpenId(null)}
        onEdit={(purchase) => (setEditing(purchase), setOpenId(null))}
        onDelete={(purchase) => setDeleting(purchase)}
      />
      <PurchaseForm open={creating || editing !== null} initial={editing ?? undefined} onClose={() => (setCreating(false), setEditing(null))} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete this auction purchase?"
        description="The purchase and its loan schedule are removed. The vehicle stays in inventory."
      />
    </div>
  )
}

function loanFor(purchase: AuctionPurchase) {
  if (!purchase.financed || !purchase.startDate || purchase.termMonths <= 0) return null
  return amortization({
    principal: purchase.amountFinanced,
    annualRate: purchase.annualRate,
    months: purchase.termMonths,
    startDate: purchase.startDate,
  })
}

function PurchaseDrawer({
  purchase,
  onClose,
  onEdit,
  onDelete,
}: {
  purchase: AuctionPurchase | null
  onClose: () => void
  onEdit: (purchase: AuctionPurchase) => void
  onDelete: (purchase: AuctionPurchase) => void
}) {
  const loan = purchase ? loanFor(purchase) : null
  const today = isoToday()
  const paid = loan ? paymentsDue(loan.rows, today) : 0
  const remaining = loan ? (paid === 0 ? purchase!.amountFinanced : loan.rows[paid - 1]?.balance ?? 0) : 0
  const interestLeft = loan ? loan.rows.slice(paid).reduce((sum, row) => sum + row.interest, 0) : 0
  const nextRow = loan && paid < loan.rows.length ? loan.rows[paid] : null
  const totalCost = purchase ? purchase.price + purchase.fees : 0

  return (
    <Drawer open={Boolean(purchase)} onClose={onClose} title={purchase?.title ?? 'Auction purchase'} width={640}>
      {!purchase ? null : !loan ? (
        <div className="flex flex-col">
          <div className="border-b border-line p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-tile bg-surface-2 text-muted">
                <Car className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[16px] font-semibold">{purchase.title}</h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {purchase.auction ?? 'Auction'}
                  {purchase.lotNo ? ` · Lot ${purchase.lotNo}` : ''} · {shortDate(purchase.purchaseDate)}
                </p>
                <div className="mt-1.5">
                  <Badge tone="success">Paid in full</Badge>
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-card border border-line bg-bg px-3 py-2.5 text-center">
              <div>
                <p className="text-[15px] font-semibold tabular-nums">{money(purchase.price)}</p>
                <p className="text-[11px] text-faint">hammer price</p>
              </div>
              <div className="border-x border-line">
                <p className="text-[15px] font-semibold tabular-nums">{money(purchase.fees)}</p>
                <p className="text-[11px] text-faint">fees</p>
              </div>
              <div>
                <p className="text-[15px] font-semibold tabular-nums">{money(totalCost)}</p>
                <p className="text-[11px] text-faint">total cost</p>
              </div>
            </div>
            <p className="mt-4 text-[12.5px] text-muted">No loan on this car. There is no amortization schedule.</p>
            <div className="mt-4 flex gap-2">
              <Button onClick={() => onEdit(purchase)}>
                <Pencil />
                Edit purchase
              </Button>
              <Button variant="ghost" onClick={() => onDelete(purchase)}>
                <Trash2 />
                Delete
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="border-b border-line p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-tile bg-accent-soft text-accent">
                <Gavel className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[16px] font-semibold">{purchase.vehicleLabel ?? purchase.title}</h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {purchase.auction ?? 'Auction'}
                  {purchase.lotNo ? ` · Lot ${purchase.lotNo}` : ''} · bought {shortDate(purchase.purchaseDate)}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone="info">{purchase.lender ?? 'Floorplan loan'}</Badge>
                  <Badge tone={paid >= loan.rows.length ? 'success' : 'neutral'}>
                    {paid >= loan.rows.length ? 'Paid off' : `${paid} of ${loan.rows.length} paid`}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-card border border-line bg-bg p-3 sm:grid-cols-4">
              <Stat label="Amount financed" value={money(purchase.amountFinanced)} />
              <Stat label="Monthly payment" value={moneyExact(loan.payment)} />
              <Stat label="Rate and term" value={`${purchase.annualRate}% · ${purchase.termMonths} mo`} />
              <Stat label="Payoff" value={`${shortDate(loan.payoffDate)}, ${loan.payoffDate.slice(0, 4)}`} />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-card border border-line p-3 sm:grid-cols-4">
              <Stat label="Balance now" value={money(remaining)} />
              <Stat label="Interest left" value={money(interestLeft)} />
              <Stat label="Total interest" value={money(loan.totalInterest)} />
              <Stat label="Total paid" value={money(loan.totalPaid)} />
            </div>

            {nextRow && (
              <div className="mt-3 flex items-center justify-between rounded-control bg-surface-2 px-3 py-2 text-[12.5px]">
                <span className="text-muted">Next payment · {shortDate(nextRow.dueDate)}</span>
                <span className="font-medium tabular-nums">{moneyExact(nextRow.payment)}</span>
              </div>
            )}
            {!nextRow && <p className="mt-3 text-[12.5px] text-success">This loan is paid off.</p>}

            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => onEdit(purchase)}>
                <Pencil />
                Edit terms
              </Button>
              <Button variant="ghost" onClick={() => onDelete(purchase)}>
                <Trash2 />
                Delete
              </Button>
            </div>
          </div>

          <section className="p-5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[13.5px] font-semibold">Amortization schedule</h3>
              <span className="text-[12px] text-faint">{loan.rows.length} payments</span>
            </div>
            <div className="mt-2 overflow-hidden rounded-control border border-line">
              <table className="w-full table-fixed text-right text-[12px] tabular-nums">
                <thead>
                  <tr className="h-9 border-b border-line bg-bg/60 text-[11.5px] text-muted">
                    <th className="w-8 px-2 text-left font-medium">#</th>
                    <th className="px-2 text-left font-medium">Due</th>
                    <th className="px-2 font-medium">Payment</th>
                    <th className="px-2 font-medium">Interest</th>
                    <th className="px-2 font-medium">Principal</th>
                    <th className="px-2 font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {loan.rows.map((row) => {
                    const isPaid = row.dueDate <= today
                    const isNext = nextRow?.index === row.index
                    return (
                      <tr
                        key={row.index}
                        className={cx(
                          'h-9',
                          isNext ? 'bg-accent-soft/60' : isPaid ? 'text-faint' : 'bg-surface',
                        )}
                      >
                        <td className="px-2 text-left">{row.index}</td>
                        <td className="px-2 text-left">{shortDate(row.dueDate)}</td>
                        <td className={cx('px-2', isNext && 'font-semibold text-fg')}>{moneyExact(row.payment)}</td>
                        <td className="px-2 text-muted">{moneyExact(row.interest)}</td>
                        <td className="px-2 text-muted">{moneyExact(row.principal)}</td>
                        <td className="px-2">{money(row.balance)}</td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="h-9 border-t border-line bg-bg/60 text-[12px] font-medium">
                    <td className="px-2 text-left" colSpan={2}>
                      Totals
                    </td>
                    <td className="px-2">{money(loan.totalPaid)}</td>
                    <td className="px-2">{money(loan.totalInterest)}</td>
                    <td className="px-2 text-muted">{money(purchase.amountFinanced)}</td>
                    <td className="px-2">—</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-2 text-[11.5px] text-faint">
              Fixed monthly payment. The last payment clears the balance. Rows in gray are already due.
            </p>
          </section>
        </div>
      )}
    </Drawer>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-faint">{label}</p>
      <p className="mt-0.5 truncate text-[13px] font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function blankPurchase(initial?: AuctionPurchase) {
  return {
    vehicleId: initial?.vehicleId ?? '',
    title: initial?.title ?? '',
    auction: initial?.auction ?? '',
    lotNo: initial?.lotNo ?? '',
    purchaseDate: initial?.purchaseDate ?? isoToday(),
    price: initial ? String(initial.price) : '',
    fees: initial ? String(initial.fees) : '0',
    downPayment: initial ? String(initial.downPayment) : '0',
    financed: (initial ? (initial.financed ? 'yes' : 'no') : 'yes') as 'yes' | 'no',
    lender: initial?.lender ?? '',
    annualRate: initial ? String(initial.annualRate) : '8.5',
    termMonths: initial ? String(initial.termMonths) : '36',
    startDate: initial?.startDate ?? isoInDays(30),
  }
}

function FieldInput(props: React.ComponentPropsWithoutRef<typeof Input>) {
  const id = useFieldId()
  return <Input id={id} {...props} />
}

function FieldSelect(props: React.ComponentPropsWithoutRef<typeof Select>) {
  const id = useFieldId()
  return <Select id={id} {...props} />
}

function PurchaseForm({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: AuctionPurchase }) {
  const toast = useToast()
  const { data: vehicles } = useVehicles()
  const [form, setForm] = useState(() => blankPurchase(initial))

  useEffect(() => {
    if (open) setForm(blankPurchase(initial))
  }, [open, initial])

  const price = Number(form.price) || 0
  const fees = Number(form.fees) || 0
  const down = Number(form.downPayment) || 0
  const financed = form.financed === 'yes'
  const months = Number(form.termMonths) || 0
  const rate = Number(form.annualRate) || 0
  const amountFinanced = Math.max(0, price + fees - down)
  const estimate = financed && months > 0 ? monthlyPayment(amountFinanced, rate, months) : 0

  const save = useApiMutation(
    (input: typeof form) => {
      if (!input.title.trim()) throw new Error('Add the vehicle or a title.')
      const payload = {
        vehicleId: input.vehicleId || null,
        title: input.title,
        auction: input.auction || null,
        lotNo: input.lotNo || null,
        purchaseDate: input.purchaseDate,
        price: Number(input.price) || 0,
        fees: Number(input.fees) || 0,
        downPayment: Number(input.downPayment) || 0,
        financed: input.financed === 'yes',
        lender: input.lender || null,
        annualRate: Number(input.annualRate) || 0,
        termMonths: Number(input.termMonths) || 0,
        startDate: input.startDate || null,
      }
      return initial
        ? api<{ purchase: AuctionPurchase }>(`/auction-purchases/${initial.id}`, { method: 'PATCH', json: payload })
        : api<{ purchase: AuctionPurchase }>('/auction-purchases', { method: 'POST', json: payload })
    },
    ['auctions', 'vehicles'],
    {
      onSuccess: () => {
        toast(initial ? 'Purchase updated' : 'Auction purchase added')
        onClose()
      },
    },
  )

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate(form)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit auction purchase' : 'Add auction purchase'}
      description="If the car was financed, the amortization schedule is built from these terms."
      width={620}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="auction-form" loading={save.isPending}>
            {initial ? 'Save' : 'Add purchase'}
          </Button>
        </>
      }
    >
      <form id="auction-form" onSubmit={submit} className="grid gap-4">
        <Field label="Vehicle in inventory">
          <FieldSelect
            value={form.vehicleId}
            onChange={(e) => {
              const vehicleId = e.target.value
              const vehicle = vehicles?.items.find((v) => v.id === vehicleId)
              setForm({
                ...form,
                vehicleId,
                title: vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : form.title,
                price: vehicle && !form.price ? String(vehicle.cost || vehicle.price) : form.price,
              })
            }}
          >
            <option value="">Not in inventory</option>
            {vehicles?.items.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.year} {vehicle.make} {vehicle.model} · {vehicle.stockNo}
              </option>
            ))}
          </FieldSelect>
        </Field>

        <Field label="Title" hint="Used if the car is not linked to inventory">
          <FieldInput required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="2023 Jeep Wrangler Sport" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Auction">
            <FieldInput value={form.auction} onChange={(e) => setForm({ ...form, auction: e.target.value })} placeholder="Manheim Spokane" />
          </Field>
          <Field label="Lot number">
            <FieldInput value={form.lotNo} onChange={(e) => setForm({ ...form, lotNo: e.target.value })} placeholder="4412" />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Purchase date">
            <FieldInput type="date" required value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} />
          </Field>
          <Field label="Hammer price">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">$</span>
              <FieldInput type="number" min={0} step={100} required className="pl-7" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </span>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Auction fees">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">$</span>
              <FieldInput type="number" min={0} step={50} className="pl-7" value={form.fees} onChange={(e) => setForm({ ...form, fees: e.target.value })} />
            </span>
          </Field>
          <Field label="Down payment">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">$</span>
              <FieldInput type="number" min={0} step={500} className="pl-7" value={form.downPayment} onChange={(e) => setForm({ ...form, downPayment: e.target.value })} />
            </span>
          </Field>
        </div>

        <Field label="Was it financed?">
          <FieldSelect value={form.financed} onChange={(e) => setForm({ ...form, financed: e.target.value as 'yes' | 'no' })}>
            <option value="yes">Yes, floorplan loan</option>
            <option value="no">No, paid in full</option>
          </FieldSelect>
        </Field>

        {financed && (
          <div className="grid gap-4 rounded-card border border-line bg-bg p-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Lender">
                <FieldInput value={form.lender} onChange={(e) => setForm({ ...form, lender: e.target.value })} placeholder="NextGear Capital" />
              </Field>
              <Field label="Term">
                <FieldSelect value={form.termMonths} onChange={(e) => setForm({ ...form, termMonths: e.target.value })}>
                  {[12, 18, 24, 30, 36, 42, 48, 60, 72, 84].map((months) => (
                    <option key={months} value={months}>
                      {months} months
                    </option>
                  ))}
                </FieldSelect>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Annual rate">
                <span className="relative block">
                  <FieldInput type="number" min={0} max={40} step={0.05} value={form.annualRate} onChange={(e) => setForm({ ...form, annualRate: e.target.value })} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">%</span>
                </span>
              </Field>
              <Field label="First payment">
                <FieldInput type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </Field>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-2.5 text-[12.5px]">
              <span className="text-muted">
                {money(amountFinanced)} financed · {rate}% · {months} months
              </span>
              <span className="font-semibold tabular-nums">{moneyExact(estimate)}/mo</span>
            </div>
          </div>
        )}

        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </form>
    </Dialog>
  )
}
