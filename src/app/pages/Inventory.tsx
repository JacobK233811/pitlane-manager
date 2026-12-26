import { Car, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import { api, useApiMutation, useVehicles } from '../lib/api'
import { cx } from '../lib/cx'
import { isActivateKey } from '../lib/keyboard'
import { money, moneyCompact } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, Field, Input, Menu, PageHeader, Select, Skeleton, useFieldId, useToast } from '../components/ui'
import { VEHICLE_STATUSES, type Vehicle, type VehicleStatus } from '../../shared/types'

const statusTone: Record<VehicleStatus, 'success' | 'warning' | 'neutral' | 'info'> = {
  available: 'success',
  pending: 'warning',
  sold: 'neutral',
  in_service: 'info',
}

const statusLabel = (status: VehicleStatus) => VEHICLE_STATUSES.find((s) => s.key === status)?.label ?? status

export function Inventory() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const { data, isLoading } = useVehicles({ q, status: status || undefined })
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Vehicle | null>(null)
  const [deleting, setDeleting] = useState<Vehicle | null>(null)

  const items = data?.items ?? []
  const available = items.filter((v) => v.status === 'available')
  const pending = items.filter((v) => v.status === 'pending')
  const stockValue = available.reduce((sum, v) => sum + v.price, 0)
  const avgDays = available.length ? Math.round(available.reduce((sum, v) => sum + v.daysOnLot, 0) / available.length) : 0

  const remove = useApiMutation(
    (id: string) => api(`/vehicles/${id}`, { method: 'DELETE' }),
    ['vehicles', 'deals', 'appointments', 'overview', 'search'],
    { onSuccess: () => setDeleting(null) },
  )

  const kpis = [
    { label: 'Available units', value: String(available.length), hint: `${items.length} in total` },
    { label: 'Stock value', value: moneyCompact(stockValue), hint: 'available only' },
    { label: 'Average days on lot', value: String(avgDays), hint: available.length ? 'available units' : 'no units' },
    { label: 'Sale pending', value: String(pending.length), hint: 'held for a buyer' },
  ]

  return (
    <div className="mx-auto max-w-[1400px] p-5 sm:p-8">
      <PageHeader
        title="Inventory"
        subtitle={data ? `${items.length} vehicles · ${money(stockValue)} in stock` : undefined}
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus />
            Add vehicle
          </Button>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-card" />)
          : kpis.map((kpi) => (
              <Card key={kpi.label} className="flex h-[104px] flex-col justify-between p-4">
                <p className="text-[13px] text-muted">{kpi.label}</p>
                <div>
                  <p className="text-[24px] font-semibold tracking-[-0.02em] tabular-nums">{kpi.value}</p>
                  <p className="mt-0.5 text-[12px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="relative block w-full max-w-[320px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search make, model, stock or VIN" className="pl-9" aria-label="Search inventory" />
        </span>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-[170px]" aria-label="Filter by status">
          <option value="">All statuses</option>
          {VEHICLE_STATUSES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </Select>
        {data && (
          <span className="ml-auto text-[12.5px] tabular-nums text-faint">
            {items.length} {items.length === 1 ? 'vehicle' : 'vehicles'}
          </span>
        )}
      </div>

      <div className="mt-3 overflow-hidden rounded-card border border-line">
        <table className="w-full table-fixed text-left text-[13.5px]">
          <thead>
            <tr className="h-10 border-b border-line bg-bg/60 text-[12.5px] text-muted">
              <th className="px-4 font-medium">Vehicle</th>
              <th className="hidden w-[13%] px-4 font-medium sm:table-cell">Status</th>
              <th className="w-[16%] px-4 text-right font-medium">Price</th>
              <th className="hidden w-[12%] px-4 text-right font-medium md:table-cell">Mileage</th>
              <th className="hidden w-[12%] px-4 text-right font-medium lg:table-cell">Days on lot</th>
              <th className="hidden w-[14%] px-4 font-medium xl:table-cell">Location</th>
              <th className="w-10 px-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isLoading &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="h-14">
                  <td className="px-4" colSpan={7}>
                    <Skeleton className="h-5 w-2/3" />
                  </td>
                </tr>
              ))}
            {items.map((v) => (
              <tr
                key={v.id}
                tabIndex={0}
                aria-label={`Edit vehicle ${v.year} ${v.make} ${v.model}`}
                onClick={() => setEditing(v)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget || !isActivateKey(e.key)) return
                  e.preventDefault()
                  setEditing(v)
                }}
                className="h-14 cursor-pointer transition-colors hover:bg-surface-2/60 focus-visible:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              >
                <td className="px-4">
                  <p className="truncate font-medium">
                    {v.year} {v.make} {v.model}
                    {v.trim && <span className="text-muted"> {v.trim}</span>}
                  </p>
                  <p className="truncate text-[12px] tabular-nums text-faint">
                    {v.stockNo}
                    {v.color ? ` · ${v.color}` : ''}
                  </p>
                </td>
                <td className="hidden px-4 sm:table-cell">
                  <Badge tone={statusTone[v.status]} dot>
                    {statusLabel(v.status)}
                  </Badge>
                </td>
                <td className="px-4 text-right font-medium tabular-nums">{money(v.price)}</td>
                <td className="hidden px-4 text-right tabular-nums text-muted md:table-cell">{v.mileage.toLocaleString('en-US')} mi</td>
                <td className={cx('hidden px-4 text-right tabular-nums lg:table-cell', v.daysOnLot > 60 ? 'font-medium text-warning' : 'text-muted')}>{v.daysOnLot}d</td>
                <td className="hidden truncate px-4 text-muted xl:table-cell">{v.location ?? '—'}</td>
                <td className="px-2" onClick={(e) => e.stopPropagation()}>
                  <Menu
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${v.year} ${v.make} ${v.model}`}>
                        <MoreHorizontal />
                      </Button>
                    }
                    items={[
                      { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(v) },
                      { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(v) },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && items.length === 0 && (
          <EmptyState
            icon={<Car />}
            title={q || status ? 'No vehicles match' : 'No vehicles yet'}
            description={q || status ? 'Try a different search or status.' : 'Add the first vehicle to start tracking your lot.'}
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus />
                Add vehicle
              </Button>
            }
          />
        )}
      </div>

      <VehicleForm open={creating || Boolean(editing)} initial={editing ?? undefined} onClose={() => (setCreating(false), setEditing(null))} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Remove this vehicle?"
        description="Deals and appointments stay, but they lose the link to this vehicle."
      />
    </div>
  )
}

function VehicleForm({ open, initial, onClose }: { open: boolean; initial?: Vehicle; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState(blankVehicle(initial))
  useEffect(() => {
    if (open) setForm(blankVehicle(initial))
  }, [open, initial])

  const save = useApiMutation(
    (input: typeof form) => {
      const payload = {
        ...input,
        year: Number(input.year) || new Date().getFullYear(),
        price: Number(input.price) || 0,
        cost: Number(input.cost) || 0,
        mileage: Number(input.mileage) || 0,
      }
      return initial
        ? api<{ vehicle: Vehicle }>(`/vehicles/${initial.id}`, { method: 'PATCH', json: payload })
        : api<{ vehicle: Vehicle }>('/vehicles', { method: 'POST', json: payload })
    },
    ['vehicles', 'overview', 'search'],
    {
      onSuccess: () => {
        toast(initial ? 'Vehicle updated' : 'Vehicle added')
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
      title={initial ? 'Edit vehicle' : 'Add vehicle'}
      description={initial ? `${initial.stockNo} · ${initial.year} ${initial.make} ${initial.model}` : 'Details show on the lot list and in lead searches.'}
      width={560}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="vehicle-form" loading={save.isPending}>
            {initial ? 'Save' : 'Add vehicle'}
          </Button>
        </>
      }
    >
      <form id="vehicle-form" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Stock number">
            <FieldInput placeholder="STK-4100" value={form.stockNo} onChange={(e) => setForm({ ...form, stockNo: e.target.value })} />
          </Field>
          <Field label="VIN">
            <FieldInput value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Year">
            <FieldInput type="number" min={1900} max={2100} required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
          </Field>
          <Field label="Make">
            <FieldInput required value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
          </Field>
          <Field label="Model">
            <FieldInput required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Trim">
            <FieldInput value={form.trim} onChange={(e) => setForm({ ...form, trim: e.target.value })} />
          </Field>
          <Field label="Body style">
            <FieldInput placeholder="SUV, Truck, Sedan" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">$</span>
              <FieldInput type="number" min={0} step={100} className="pl-7" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </span>
          </Field>
          <Field label="Cost">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">$</span>
              <FieldInput type="number" min={0} step={100} className="pl-7" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
            </span>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mileage">
            <FieldInput type="number" min={0} step={10} value={form.mileage} onChange={(e) => setForm({ ...form, mileage: e.target.value })} />
          </Field>
          <Field label="Status">
            <FieldSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}>
              {VEHICLE_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </FieldSelect>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Colour">
            <FieldInput value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </Field>
          <Field label="Location">
            <FieldInput placeholder="Front lot" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </Field>
        </div>
        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </form>
    </Dialog>
  )
}

function FieldInput(props: React.ComponentPropsWithoutRef<typeof Input>) {
  const id = useFieldId()
  return <Input id={id} {...props} />
}

function FieldSelect(props: React.ComponentPropsWithoutRef<typeof Select>) {
  const id = useFieldId()
  return <Select id={id} {...props} />
}

function blankVehicle(initial?: Vehicle) {
  return {
    stockNo: initial?.stockNo ?? '',
    vin: initial?.vin ?? '',
    year: initial ? String(initial.year) : String(new Date().getFullYear()),
    make: initial?.make ?? '',
    model: initial?.model ?? '',
    trim: initial?.trim ?? '',
    body: initial?.body ?? '',
    color: initial?.color ?? '',
    price: initial ? String(initial.price) : '',
    cost: initial ? String(initial.cost) : '',
    mileage: initial ? String(initial.mileage) : '',
    status: initial?.status ?? ('available' as VehicleStatus),
    location: initial?.location ?? '',
  }
}
