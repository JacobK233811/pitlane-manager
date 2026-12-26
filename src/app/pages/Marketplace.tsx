import {
  Armchair,
  CalendarPlus,
  CircleDot,
  Clock,
  Hammer,
  KeyRound,
  Lightbulb,
  MapPin,
  Plus,
  Search,
  Shield,
  Sparkles,
  Star,
  Users,
  Wrench,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'

import {
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  Drawer,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Stars,
  Textarea,
  useFieldId,
  useToast,
} from '../components/ui'
import { api, useApiMutation, useJobs, useVendor, useVendors, useVehicles } from '../lib/api'
import { cx } from '../lib/cx'
import { clockTime, dayHeading, money, relativeTime } from '../lib/format'
import { VENDOR_CATEGORIES, type Vendor, type VendorCategory, type VendorSlot } from '../../shared/types'

const categoryIcon: Record<VendorCategory, ReactNode> = {
  tires: <CircleDot />,
  headlight: <Lightbulb />,
  body_detail: <Sparkles />,
  glass: <Shield />,
  pdr: <Hammer />,
  upholstery: <Armchair />,
  mobile_mechanic: <Wrench />,
  keys: <KeyRound />,
}

const categoryLabel = Object.fromEntries(VENDOR_CATEGORIES.map((c) => [c.key, c.label])) as Record<string, string>
const categoryBlurb = Object.fromEntries(VENDOR_CATEGORIES.map((c) => [c.key, c.blurb])) as Record<string, string>

const pad = (n: number) => String(n).padStart(2, '0')
const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

export function Marketplace() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<VendorCategory | ''>('')
  const { data, isLoading } = useVendors()
  const { data: jobsData } = useJobs()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Vendor | null>(null)
  const [addingSlot, setAddingSlot] = useState<Vendor | null>(null)
  const [booking, setBooking] = useState<{ vendor: Vendor; slot?: VendorSlot } | null>(null)

  const all = data?.items ?? []
  const vendors = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((vendor) => {
      if (category && vendor.category !== category) return false
      if (!needle) return true
      return [vendor.name, vendor.business, vendor.headline, vendor.area ?? '', ...vendor.skills].join(' ').toLowerCase().includes(needle)
    })
  }, [all, q, category])

  const jobs = jobsData?.items ?? []
  const availableNow = all.filter((vendor) => vendor.available).length
  const rated = all.filter((vendor) => vendor.rating !== null)
  const avgRating = rated.length
    ? rated.reduce((sum, vendor) => sum + (vendor.rating ?? 0) * vendor.ratingCount, 0) / rated.reduce((sum, vendor) => sum + vendor.ratingCount, 0)
    : null
  const openJobs = jobs.filter((job) => job.status === 'requested' || job.status === 'accepted' || job.status === 'in_progress')
  const nextVisit = [...openJobs].sort((a, b) => a.startsAt - b.startsAt)[0]
  const counts = Object.fromEntries(VENDOR_CATEGORIES.map((c) => [c.key, all.filter((vendor) => vendor.category === c.key).length])) as Record<string, number>

  const kpis = [
    { label: 'Vendors taking work', value: String(availableNow), hint: `${all.length} in the network`, icon: <Users /> },
    {
      label: 'Satisfaction',
      value: avgRating === null ? '—' : avgRating.toFixed(1),
      hint: `${rated.reduce((sum, vendor) => sum + vendor.ratingCount, 0)} rated jobs`,
      icon: <Star />,
    },
    { label: 'Open work orders', value: String(openJobs.length), hint: openJobs.length === 1 ? '1 job needs a hand' : 'booked or waiting', icon: <Clock /> },
    {
      label: 'Next visit',
      value: nextVisit ? dayHeading(nextVisit.startsAt) : '—',
      hint: nextVisit ? `${clockTime(nextVisit.startsAt)} · ${nextVisit.vendorName}` : 'Nothing booked',
      icon: <CalendarPlus />,
    },
  ]

  return (
    <div className="mx-auto max-w-[1200px] p-5 sm:p-8">
      <PageHeader
        title="Marketplace"
        subtitle="Independent vendors post their free times. Book them for lot work, then rate the result."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus />
            Post availability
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

      <div className="mt-6">
        <p className="text-[13px] font-medium">What do you need done?</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {VENDOR_CATEGORIES.map((c) => {
            const active = category === c.key
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(active ? '' : c.key)}
                className={cx(
                  'flex items-center gap-2.5 rounded-card border px-3 py-2.5 text-left transition-colors',
                  active ? 'border-fg bg-fg text-white' : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2',
                )}
              >
                <span className={cx('grid size-8 shrink-0 place-items-center rounded-tile [&_svg]:size-4', active ? 'bg-white/15' : 'bg-surface-2 text-muted')}>
                  {categoryIcon[c.key]}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{c.label}</span>
                  <span className={cx('block truncate text-[11.5px]', active ? 'text-white/60' : 'text-faint')}>
                    {counts[c.key]} {counts[c.key] === 1 ? 'vendor' : 'vendors'}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="relative block w-full max-w-[340px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a skill, vendor or area" className="pl-9" aria-label="Search vendors" />
        </span>
        {category && (
          <Button size="sm" onClick={() => setCategory('')}>
            {categoryLabel[category]} · clear
          </Button>
        )}
        {data && (
          <span className="ml-auto text-[12.5px] tabular-nums text-faint">
            {vendors.length} {vendors.length === 1 ? 'vendor' : 'vendors'}
          </span>
        )}
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {isLoading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[268px] rounded-card" />)}
        {!isLoading &&
          vendors.map((vendor) => (
            <VendorCard
              key={vendor.id}
              vendor={vendor}
              onOpen={() => setSelectedId(vendor.id)}
              onBook={() => setBooking({ vendor })}
            />
          ))}
      </div>

      {!isLoading && vendors.length === 0 && (
        <Card className="mt-3">
          <EmptyState
            icon={<Search />}
            title="No vendors match"
            description="Try another category or search. You can also post availability for a new vendor."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus />
                Post availability
              </Button>
            }
          />
        </Card>
      )}

      <VendorDrawer
        vendorId={selectedId}
        onClose={() => setSelectedId(null)}
        onBook={(vendor, slot) => setBooking({ vendor, slot })}
        onAddSlot={(vendor) => setAddingSlot(vendor)}
        onEdit={(vendor) => setEditing(vendor)}
      />

      <BookingDialog booking={booking} onClose={() => setBooking(null)} />
      <VendorForm open={creating || editing !== null} initial={editing ?? undefined} onClose={() => (setCreating(false), setEditing(null))} />
      <SlotForm vendor={addingSlot} onClose={() => setAddingSlot(null)} />
    </div>
  )
}

function VendorCard({ vendor, onOpen, onBook }: { vendor: Vendor; onOpen: () => void; onBook: () => void }) {
  return (
    <Card className="flex flex-col p-4">
      <button type="button" onClick={onOpen} className="flex items-start gap-3 text-left">
        <Avatar name={vendor.name} hue={vendor.hue} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold">{vendor.name}</span>
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-muted">{vendor.business}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral">{categoryLabel[vendor.category]}</Badge>
            {vendor.available && (
              <Badge tone="success" dot>
                Taking work
              </Badge>
            )}
          </span>
        </span>
      </button>

      <div className="mt-3 flex items-center gap-1.5 text-[12.5px]">
        {vendor.rating !== null ? (
          <>
            <Stars rating={vendor.rating} size={13} />
            <span className="font-medium tabular-nums">{vendor.rating.toFixed(1)}</span>
            <span className="text-faint">({vendor.ratingCount} rated)</span>
          </>
        ) : (
          <span className="text-faint">No ratings yet</span>
        )}
      </div>

      <p className="mt-2 line-clamp-2 min-h-[34px] text-[12.5px] leading-snug text-muted">{vendor.headline}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-faint">
        <span className="inline-flex items-center gap-1 font-medium tabular-nums text-fg">
          {money(vendor.hourlyRate)}
          <span className="font-normal text-faint">/hr</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" />
          {vendor.minHours} hr min
        </span>
        {vendor.area && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">
              {vendor.area} · {vendor.travelRadius} mi
            </span>
          </span>
        )}
      </div>

      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <span className="min-w-0 text-[12px]">
          {vendor.nextAvailable ? (
            <>
              <span className="block text-faint">Next opening</span>
              <span className="block truncate font-medium">
                {dayHeading(vendor.nextAvailable)} · {clockTime(vendor.nextAvailable)}
              </span>
            </>
          ) : (
            <span className="text-faint">No posted times</span>
          )}
        </span>
        <Button variant="secondary" size="sm" onClick={onBook} disabled={vendor.nextAvailable === null}>
          Book a visit
        </Button>
      </div>
    </Card>
  )
}

// Vendor drawer: profile, posted times and past work.

function groupSlots(slots: VendorSlot[]) {
  const map = new Map<number, VendorSlot[]>()
  for (const slot of slots) {
    const day = new Date(slot.startsAt)
    day.setHours(0, 0, 0, 0)
    const list = map.get(day.getTime()) ?? []
    list.push(slot)
    map.set(day.getTime(), list)
  }
  return [...map.entries()]
}

function VendorDrawer({
  vendorId,
  onClose,
  onBook,
  onAddSlot,
  onEdit,
}: {
  vendorId: string | null
  onClose: () => void
  onBook: (vendor: Vendor, slot?: VendorSlot) => void
  onAddSlot: (vendor: Vendor) => void
  onEdit: (vendor: Vendor) => void
}) {
  const { data, isLoading } = useVendor(vendorId)
  const vendor = data?.vendor
  const slots = data?.slots ?? []
  const jobs = data?.jobs ?? []

  return (
    <Drawer open={Boolean(vendorId)} onClose={onClose} title={vendor?.name ?? 'Vendor'} width={560}>
      {isLoading || !vendor ? (
        <div className="flex flex-col gap-3 p-5">
          <Skeleton className="h-20" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="border-b border-line p-5">
            <div className="flex items-start gap-3">
              <Avatar name={vendor.name} hue={vendor.hue} size={48} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[16px] font-semibold">{vendor.name}</h2>
                <p className="truncate text-[12.5px] text-muted">{vendor.business}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone="neutral">{categoryLabel[vendor.category]}</Badge>
                  {vendor.available ? (
                    <Badge tone="success" dot>
                      Taking work
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Fully booked</Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-card border border-line bg-bg px-3 py-2.5 text-center">
              <div>
                <p className="text-[15px] font-semibold tabular-nums">{vendor.rating === null ? '—' : vendor.rating.toFixed(1)}</p>
                <p className="text-[11px] text-faint">score · {vendor.ratingCount} rated</p>
              </div>
              <div className="border-x border-line">
                <p className="text-[15px] font-semibold tabular-nums">{vendor.jobsDone}</p>
                <p className="text-[11px] text-faint">jobs done</p>
              </div>
              <div>
                <p className="text-[15px] font-semibold tabular-nums">{money(vendor.hourlyRate)}</p>
                <p className="text-[11px] text-faint">per hour</p>
              </div>
            </div>

            {vendor.bio && <p className="mt-4 text-[13px] leading-relaxed text-muted">{vendor.bio}</p>}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {vendor.skills.map((skill) => (
                <span key={skill} className="rounded-[7px] bg-surface-2 px-2 py-1 text-[11.5px] text-muted">
                  {skill}
                </span>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-faint">
              {vendor.area && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {vendor.area} · travels {vendor.travelRadius} mi
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" /> {vendor.minHours} hr minimum
              </span>
              {vendor.phone && <span className="tabular-nums">{vendor.phone}</span>}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => onBook(vendor)}>
                <CalendarPlus />
                Request a visit
              </Button>
              <Button onClick={() => onAddSlot(vendor)}>
                <Plus />
                Add availability
              </Button>
              <Button variant="ghost" onClick={() => onEdit(vendor)}>
                Edit profile
              </Button>
            </div>
          </div>

          <section className="border-b border-line p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13.5px] font-semibold">Posted availability</h3>
              <span className="text-[12px] text-faint">{slots.filter((slot) => !slot.booked).length} open</span>
            </div>
            {slots.length === 0 ? (
              <p className="mt-2 text-[12.5px] text-muted">No times posted. Ask the vendor to post their free slots.</p>
            ) : (
              <div className="mt-3 flex flex-col gap-4">
                {groupSlots(slots).map(([day, list]) => (
                  <div key={day}>
                    <p className="text-[12px] font-medium text-muted">{dayHeading(day)}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {list.map((slot) => (
                        <button
                          key={slot.id}
                          type="button"
                          disabled={slot.booked}
                          onClick={() => onBook(vendor, slot)}
                          className={cx(
                            'h-9 rounded-control border px-3 text-[12.5px] font-medium tabular-nums transition-colors',
                            slot.booked
                              ? 'cursor-not-allowed border-line bg-surface-2 text-faint line-through'
                              : 'border-line-strong bg-surface text-fg hover:border-fg',
                          )}
                        >
                          {clockTime(slot.startsAt)}
                          <span className="ml-1 font-normal text-faint">{Math.round(slot.durationMin / 60)}h</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="p-5">
            <h3 className="text-[13.5px] font-semibold">Recent work and scores</h3>
            {jobs.length === 0 ? (
              <p className="mt-2 text-[12.5px] text-muted">No jobs yet. The first rating sets the score.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {jobs.slice(0, 6).map((job) => (
                  <li key={job.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium">{job.service}</p>
                      <p className="mt-0.5 truncate text-[12px] text-faint">
                        {job.vehicleLabel ?? 'No vehicle'} · {relativeTime(job.startsAt)}
                      </p>
                      {job.feedback && <p className="mt-1 line-clamp-2 text-[12px] text-muted">“{job.feedback}”</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      {job.rating ? <Stars rating={job.rating} size={12} /> : <span className="text-[11.5px] text-faint">Not rated</span>}
                      <p className="mt-1 text-[11.5px] tabular-nums text-faint">{job.status.replace('_', ' ')}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Drawer>
  )
}

// Booking and forms

function nextSlotStart(): Date {
  const d = new Date(Date.now() + 86_400_000)
  d.setHours(9, 0, 0, 0)
  return d
}

function BookingDialog({ booking, onClose }: { booking: { vendor: Vendor; slot?: VendorSlot } | null; onClose: () => void }) {
  const toast = useToast()
  const { data: vehicles } = useVehicles()
  const vendor = booking?.vendor
  const [form, setForm] = useState(() => blankBooking(booking?.slot))
  const [error, setError] = useState('')

  useEffect(() => {
    if (booking) {
      setForm(blankBooking(booking.slot))
      setError('')
    }
  }, [booking])

  const duration = Number(form.durationMin) || 120
  const estimate = vendor ? Math.round(vendor.hourlyRate * Math.max(vendor.minHours, duration / 60)) : 0

  const save = useApiMutation(
    (input: typeof form) => {
      const startsAt = new Date(`${input.date}T${input.time}:00`).getTime()
      if (!input.service.trim()) throw new Error('Say what the job is.')
      if (!input.date || !input.time || !Number.isFinite(startsAt)) throw new Error('Choose a valid date and time.')
      return api('/marketplace/jobs', {
        method: 'POST',
        json: {
          vendorId: vendor?.id,
          service: input.service,
          vehicleId: input.vehicleId || null,
          startsAt,
          durationMin: Number(input.durationMin),
          notes: input.notes || null,
        },
      })
    },
    ['jobs', 'vendors', 'vendor', 'search'],
    {
      onSuccess: () => {
        toast('Work order sent to the vendor')
        onClose()
      },
    },
  )

  function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    save.mutate(form)
  }

  return (
    <Dialog
      open={Boolean(booking)}
      onClose={onClose}
      title={vendor ? `Book ${vendor.name}` : 'Book a vendor'}
      description={vendor ? `${categoryLabel[vendor.category]} · ${money(vendor.hourlyRate)}/hr` : undefined}
      width={520}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="booking-form" loading={save.isPending}>
            Send request
          </Button>
        </>
      }
    >
      <form id="booking-form" onSubmit={submit} className="grid gap-4">
        <Field label="Job">
          <Input
            required
            value={form.service}
            onChange={(e) => setForm({ ...form, service: e.target.value })}
            placeholder={vendor ? `e.g. ${vendor.skills[0] ?? 'Lot work'}` : 'What needs doing?'}
          />
        </Field>
        <Field label="Vehicle">
          <Select value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
            <option value="">No vehicle chosen</option>
            {vehicles?.items.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.year} {vehicle.make} {vehicle.model} · {vehicle.stockNo}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Time">
            <Input required type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          </Field>
        </div>
        <Field label="Time needed">
          <Select value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })}>
            {[60, 90, 120, 180, 240].map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes < 120 ? `${minutes} min` : `${minutes / 60} hours`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notes for the vendor">
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Gate code, car location, what to bring" />
        </Field>
        {vendor && (
          <div className="flex items-center justify-between rounded-control border border-line bg-bg px-3 py-2.5 text-[12.5px]">
            <span className="text-muted">
              {money(vendor.hourlyRate)}/hr · {vendor.minHours} hr minimum
            </span>
            <span className="font-medium tabular-nums">Estimate {money(estimate)}</span>
          </div>
        )}
        {(error || save.error?.message) && <p role="alert" className="text-[13px] text-danger">{error || save.error?.message}</p>}
      </form>
    </Dialog>
  )
}

function blankBooking(slot?: VendorSlot) {
  const start = slot ? new Date(slot.startsAt) : nextSlotStart()
  return {
    service: '',
    vehicleId: '',
    date: dateValue(start),
    time: timeValue(start),
    durationMin: String(slot?.durationMin ?? 120),
    notes: '',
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

function FieldTextarea(props: React.ComponentPropsWithoutRef<typeof Textarea>) {
  const id = useFieldId()
  return <Textarea id={id} {...props} />
}

function blankVendor(initial?: Vendor) {
  return {
    name: initial?.name ?? '',
    business: initial?.business ?? '',
    category: (initial?.category ?? 'tires') as VendorCategory,
    headline: initial?.headline ?? '',
    hourlyRate: initial ? String(initial.hourlyRate) : '75',
    minHours: initial ? String(initial.minHours) : '1',
    area: initial?.area ?? '',
    travelRadius: initial ? String(initial.travelRadius) : '20',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    skills: initial?.skills.join(', ') ?? '',
    bio: initial?.bio ?? '',
    available: initial ? (initial.available ? 'yes' : 'no') : 'yes',
  }
}

function VendorForm({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: Vendor }) {
  const toast = useToast()
  const [form, setForm] = useState(() => blankVendor(initial))

  useEffect(() => {
    if (open) setForm(blankVendor(initial))
  }, [open, initial])

  const save = useApiMutation(
    (input: typeof form) => {
      const payload = {
        name: input.name,
        business: input.business,
        category: input.category,
        headline: input.headline,
        hourlyRate: Number(input.hourlyRate) || 0,
        minHours: Number(input.minHours) || 1,
        area: input.area,
        travelRadius: Number(input.travelRadius) || 0,
        phone: input.phone,
        email: input.email,
        skills: input.skills,
        bio: input.bio,
        available: input.available === 'yes',
      }
      return initial
        ? api<{ vendor: Vendor }>(`/marketplace/vendors/${initial.id}`, { method: 'PATCH', json: payload })
        : api<{ vendor: Vendor }>('/marketplace/vendors', { method: 'POST', json: payload })
    },
    ['vendors', 'vendor', 'search'],
    {
      onSuccess: () => {
        toast(initial ? 'Vendor updated' : 'Vendor joined the marketplace')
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
      title={initial ? 'Edit vendor profile' : 'Post availability'}
      description={initial ? 'The profile dealers see when they book.' : 'Add an independent vendor, their rate and the work they take.'}
      width={560}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="vendor-form" loading={save.isPending}>
            {initial ? 'Save' : 'Add vendor'}
          </Button>
        </>
      }
    >
      <form id="vendor-form" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <FieldInput required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Business">
            <FieldInput value={form.business} onChange={(e) => setForm({ ...form, business: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <FieldSelect value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as VendorCategory })}>
              {VENDOR_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </FieldSelect>
          </Field>
          <Field label="Minimum hours">
            <FieldSelect value={form.minHours} onChange={(e) => setForm({ ...form, minHours: e.target.value })}>
              {[1, 2, 3, 4].map((hours) => (
                <option key={hours} value={hours}>
                  {hours} hr minimum
                </option>
              ))}
            </FieldSelect>
          </Field>
        </div>
        <Field label="Headline" hint={categoryBlurb[form.category]}>
          <FieldInput required value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="What do you do for a lot?" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hourly rate">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] text-faint">$</span>
              <FieldInput type="number" min={0} step={5} className="pl-7" value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })} />
            </span>
          </Field>
          <Field label="Taking work">
            <FieldSelect value={form.available} onChange={(e) => setForm({ ...form, available: e.target.value })}>
              <option value="yes">Yes, book me</option>
              <option value="no">No, booked out</option>
            </FieldSelect>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Area">
            <FieldInput value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Spokane Valley" />
          </Field>
          <Field label="Travel radius">
            <FieldInput type="number" min={0} step={5} value={form.travelRadius} onChange={(e) => setForm({ ...form, travelRadius: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone">
            <FieldInput value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Email">
            <FieldInput type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
        </div>
        <Field label="Skills" hint="Separate with commas">
          <FieldInput value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="Mount and balance, Rim repair" />
        </Field>
        <Field label="About">
          <FieldTextarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Years on the tools, what you bring, how you work" />
        </Field>
        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </form>
    </Dialog>
  )
}

function SlotForm({ vendor, onClose }: { vendor: Vendor | null; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState(() => blankSlot())

  useEffect(() => {
    if (vendor) setForm(blankSlot())
  }, [vendor])

  const save = useApiMutation(
    (input: typeof form) => {
      const startsAt = new Date(`${input.date}T${input.time}:00`).getTime()
      if (!input.date || !input.time || !Number.isFinite(startsAt)) throw new Error('Choose a valid date and time.')
      return api(`/marketplace/vendors/${vendor?.id}/slots`, {
        method: 'POST',
        json: { startsAt, durationMin: Number(input.durationMin), note: input.note || null },
      })
    },
    ['vendor', 'vendors'],
    {
      onSuccess: () => {
        toast('Availability posted')
        onClose()
      },
    },
  )

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate(form)
  }

  const start = new Date()
  const day = dateValue(start)
  const end = dateValue(new Date(start.getTime() + 30 * 86_400_000))

  return (
    <Dialog
      open={Boolean(vendor)}
      onClose={onClose}
      title={vendor ? `Post a time for ${vendor.name}` : 'Post availability'}
      description="Dealers book this window. You can add more windows any time."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="slot-form" loading={save.isPending}>
            Post time
          </Button>
        </>
      }
    >
      <form id="slot-form" onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <FieldInput required type="date" min={day} max={end} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Start time">
            <FieldInput required type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          </Field>
        </div>
        <Field label="Length">
          <FieldSelect value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })}>
            {[60, 120, 180, 240].map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes / 60} hours
              </option>
            ))}
          </FieldSelect>
        </Field>
        <Field label="Note">
          <FieldInput value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Morning slot, bring the balancer" />
        </Field>
        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </form>
    </Dialog>
  )
}

function blankSlot() {
  const start = nextSlotStart()
  return { date: dateValue(start), time: '09:00', durationMin: '120', note: '' }
}
