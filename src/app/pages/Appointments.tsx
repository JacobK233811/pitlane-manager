import { Bell, Calendar, Car, Copy, ExternalLink, Globe, KeyRound, MoreHorizontal, Pencil, Phone, Plus, Trash2, Wrench } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  Menu,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  useFieldId,
  useToast,
} from '../components/ui'
import { api, useApiMutation, useAppointments, useBookingPage, useContacts, useMe, useVehicles } from '../lib/api'
import { cx } from '../lib/cx'
import {
  BOOKING_DEFAULTS,
  LEAD_OPTIONS,
  SLOT_OPTIONS,
  TIMEZONE_OPTIONS,
  WEEKDAY_LABELS,
  minuteLabel,
  reminderSettingLabel,
  timezoneLabel,
} from '../../shared/booking'
import type { Appointment, AppointmentKind, AppointmentStatus, BookingPage } from '../../shared/types'

const DAY = 86_400_000

const kindMeta: Record<AppointmentKind, { label: string; icon: React.ReactNode }> = {
  test_drive: { label: 'Test drive', icon: <Car className="size-3.5" /> },
  service: { label: 'Service', icon: <Wrench className="size-3.5" /> },
  delivery: { label: 'Delivery', icon: <KeyRound className="size-3.5" /> },
  call: { label: 'Call', icon: <Phone className="size-3.5" /> },
}

const statusMeta: Record<AppointmentStatus, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'info' },
  showed: { label: 'Showed', tone: 'success' },
  no_show: { label: 'No-show', tone: 'danger' },
  canceled: { label: 'Canceled', tone: 'neutral' },
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const clock = (ts: number) => new Date(ts).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })
const startOfDay = (ts = Date.now()) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function dayLabel(ts: number): string {
  const diff = Math.round((startOfDay(ts) - startOfDay()) / DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return new Date(ts).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function Appointments() {
  const { data, isLoading } = useAppointments()
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [deleting, setDeleting] = useState<Appointment | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)

  const items = data?.items ?? []
  const today = startOfDay()
  const tomorrow = today + DAY

  const scheduled = items.filter((a) => a.status !== 'canceled')
  const todayItems = scheduled.filter((a) => a.startsAt >= today && a.startsAt < tomorrow)
  const weekItems = scheduled.filter((a) => a.startsAt >= today && a.startsAt < today + 7 * DAY)
  const noShows = items.filter((a) => a.status === 'no_show' && a.startsAt >= Date.now() - 30 * DAY)
  const upcoming = [...scheduled.filter((a) => a.startsAt >= today)].sort((a, b) => a.startsAt - b.startsAt)
  const past = [...items.filter((a) => a.startsAt < today)].sort((a, b) => b.startsAt - a.startsAt).slice(0, 25)

  const groups = useMemo(() => {
    const map = new Map<number, Appointment[]>()
    for (const appointment of upcoming) {
      const key = startOfDay(appointment.startsAt)
      const list = map.get(key) ?? []
      list.push(appointment)
      map.set(key, list)
    }
    return [...map.entries()]
  }, [upcoming])

  const update = useApiMutation(
    (input: { id: string; status: AppointmentStatus }) => api(`/appointments/${input.id}`, { method: 'PATCH', json: { status: input.status } }),
    ['appointments', 'overview'],
    { onSuccess: (_result, input) => toast(`Marked ${statusMeta[input.status].label.toLowerCase()}`) },
  )
  const remove = useApiMutation((id: string) => api(`/appointments/${id}`, { method: 'DELETE' }), ['appointments', 'overview'], {
    onSuccess: () => {
      toast('Appointment deleted')
      setDeleting(null)
    },
  })

  const kpis = [
    { label: 'Today', value: String(todayItems.length), hint: todayItems[0] ? `Next at ${clock(todayItems[0].startsAt)}` : 'Nothing booked' },
    { label: 'Next 7 days', value: String(weekItems.length), hint: 'Test drives, deliveries and calls' },
    { label: 'No-shows', value: String(noShows.length), hint: 'Last 30 days' },
  ]

  return (
    <div className="mx-auto max-w-[1100px] p-5 sm:p-8">
      <PageHeader
        title="Appointments"
        subtitle={data ? `${weekItems.length} scheduled this week` : undefined}
        actions={
          <div className="flex items-center gap-2">
            <Button onClick={() => setBookingOpen(true)}>
              <Globe />
              Booking link
            </Button>
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus />
              New appointment
            </Button>
          </div>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {isLoading
          ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-card" />)
          : kpis.map((kpi) => (
              <Card key={kpi.label} className="flex h-[92px] flex-col justify-between p-4">
                <p className="text-[13px] text-muted">{kpi.label}</p>
                <div>
                  <p className="text-[22px] font-semibold tabular-nums tracking-[-0.02em]">{kpi.value}</p>
                  <p className="mt-0.5 truncate text-[12px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
      </div>

      <div className="mt-6">
        {isLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-card" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Calendar />}
              title="No appointments booked"
              description="Book a test drive, a delivery or a follow-up call and it shows up here."
              action={
                <Button variant="primary" onClick={() => setCreating(true)}>
                  <Plus />
                  New appointment
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="flex flex-col gap-7">
            {groups.map(([day, list]) => (
              <section key={day}>
                <header className="mb-2 flex items-baseline gap-2 px-1">
                  <h2 className="text-[14px] font-semibold">{dayLabel(day)}</h2>
                  <span className="text-[12.5px] tabular-nums text-faint">
                    {list.length} {list.length === 1 ? 'appointment' : 'appointments'}
                  </span>
                </header>
                <div className="overflow-hidden rounded-card border border-line bg-surface">
                  {list.map((appointment) => (
                    <Row
                      key={appointment.id}
                      appointment={appointment}
                      onStatus={(status) => update.mutate({ id: appointment.id, status })}
                      onEdit={() => setEditing(appointment)}
                      onDelete={() => setDeleting(appointment)}
                      busy={update.isPending && update.variables?.id === appointment.id}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {past.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className="flex h-8 items-center gap-2 px-1 text-[13px] font-medium text-muted transition-colors hover:text-fg"
          >
            {showPast ? 'Hide past appointments' : `Past appointments (${past.length})`}
          </button>
          {showPast && (
            <div className="mt-2 overflow-hidden rounded-card border border-line bg-surface opacity-80">
              {past.map((appointment) => (
                <Row
                  key={appointment.id}
                  appointment={appointment}
                  onStatus={(status) => update.mutate({ id: appointment.id, status })}
                  onEdit={() => setEditing(appointment)}
                  onDelete={() => setDeleting(appointment)}
                  past
                />
              ))}
            </div>
          )}
        </div>
      )}

      <AppointmentForm open={creating} onClose={() => setCreating(false)} />
      <AppointmentForm open={editing !== null} initial={editing ?? undefined} onClose={() => setEditing(null)} />
      <BookingDialog open={bookingOpen} onClose={() => setBookingOpen(false)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete this appointment?"
        description="The time is released and the customer is no longer expected."
      />
    </div>
  )
}

function Row({
  appointment,
  onStatus,
  onEdit,
  onDelete,
  past,
  busy,
}: {
  appointment: Appointment
  onStatus: (status: AppointmentStatus) => void
  onEdit: () => void
  onDelete: () => void
  past?: boolean
  busy?: boolean
}) {
  const kind = kindMeta[appointment.kind]
  const status = statusMeta[appointment.status]
  const name = appointment.contactName ?? 'No customer'

  return (
    <div className={cx('flex min-h-[64px] items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0', busy && 'opacity-60')}>
      <div className="w-[74px] shrink-0">
        <p className="text-[13.5px] font-medium tabular-nums">{clock(appointment.startsAt)}</p>
        <p className="text-[11.5px] tabular-nums text-faint">{appointment.durationMin} min</p>
      </div>
      <div className="hidden shrink-0 sm:block">
        <Avatar name={name} hue={appointment.contactHue ?? 220} size={30} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          {appointment.contactId ? (
            <Link to={`/contacts/${appointment.contactId}`} className="truncate text-[13.5px] font-medium hover:underline">
              {name}
            </Link>
          ) : (
            <span className="truncate text-[13.5px] font-medium text-muted">{name}</span>
          )}
          <span className={cx('hidden items-center gap-1 text-[12px] sm:inline-flex', past ? 'text-faint' : 'text-muted')}>
            {kind.icon}
            {kind.label}
          </span>
        </div>
        <p className="mt-0.5 flex min-w-0 items-center gap-2 text-[12.5px] text-faint">
          <span className="truncate">
            {appointment.vehicleLabel ?? (appointment.kind === 'call' ? 'Phone call' : 'No vehicle chosen')}
            {past && appointment.status !== 'scheduled' ? ` · ${new Date(appointment.startsAt).toLocaleDateString('en', { month: 'short', day: 'numeric' })}` : ''}
          </span>
          {appointment.reminderAt !== null && appointment.startsAt > Date.now() && (
            <span
              className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-accent"
              title={`Reminder queued for ${new Date(appointment.reminderAt).toLocaleString()}`}
            >
              <Bell className="size-3" />
              Reminder {dayLabel(appointment.reminderAt)} {clock(appointment.reminderAt)}
            </span>
          )}
        </p>
      </div>
      <Badge tone={status.tone} className="hidden sm:inline-flex">
        {status.label}
      </Badge>
      <Menu
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`}>
            <MoreHorizontal />
          </Button>
        }
        items={[
          ...(['confirmed', 'showed', 'no_show', 'canceled'] as AppointmentStatus[])
            .filter((key) => key !== appointment.status)
            .map((key) => ({ label: `Mark ${statusMeta[key].label.toLowerCase()}`, onSelect: () => onStatus(key) })),
          { label: 'Edit', icon: <Pencil />, onSelect: onEdit },
          { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: onDelete },
        ]}
      />
    </div>
  )
}

function defaultStart(): Date {
  const d = new Date(Date.now() + 3_600_000)
  d.setMinutes(0, 0, 0)
  return d
}

function blankAppointment(initial?: Appointment) {
  const start = initial ? new Date(initial.startsAt) : defaultStart()
  return {
    contactId: initial?.contactId ?? '',
    vehicleId: initial?.vehicleId ?? '',
    kind: initial?.kind ?? ('test_drive' as AppointmentKind),
    date: dateValue(start),
    time: timeValue(start),
    durationMin: String(initial?.durationMin ?? 45),
    status: initial?.status ?? ('scheduled' as AppointmentStatus),
    notes: initial?.notes ?? '',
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

function AppointmentForm({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: Appointment }) {
  const toast = useToast()
  const { data: contacts } = useContacts({ sort: 'name' })
  const { data: vehicles } = useVehicles()
  const [form, setForm] = useState(() => blankAppointment(initial))
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setForm(blankAppointment(initial))
      setError('')
    }
  }, [open, initial])

  const save = useApiMutation(
    (input: typeof form) => {
      const startsAt = new Date(`${input.date}T${input.time}:00`).getTime()
      if (!input.date || !input.time || !Number.isFinite(startsAt)) throw new Error('Choose a valid date and time.')
      const payload = {
        contactId: input.contactId || null,
        vehicleId: input.vehicleId || null,
        kind: input.kind,
        startsAt,
        durationMin: Number(input.durationMin),
        status: input.status,
        notes: input.notes || null,
        // The browser knows the lot's zone when there is no booking page yet.
        timezone: browserTimezone(),
      }
      return initial
        ? api<{ appointment: Appointment }>(`/appointments/${initial.id}`, { method: 'PATCH', json: payload })
        : api<{ appointment: Appointment }>('/appointments', { method: 'POST', json: payload })
    },
    ['appointments', 'overview', 'contacts', 'contact'],
    {
      onSuccess: () => {
        toast(initial ? 'Appointment updated' : 'Appointment booked')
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
      open={open}
      onClose={onClose}
      title={initial ? 'Edit appointment' : 'New appointment'}
      description="Test drives, deliveries, service visits and calls."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="appointment-form" loading={save.isPending}>
            {initial ? 'Save' : 'Book'}
          </Button>
        </>
      }
    >
      <form id="appointment-form" onSubmit={submit} className="grid gap-4">
        <Field label="Customer">
          <FieldSelect value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
            <option value="">None yet</option>
            {contacts?.items.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.firstName} {contact.lastName}
                {contact.phone ? ` · ${contact.phone}` : ''}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <Field label="Vehicle">
          <FieldSelect value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
            <option value="">No vehicle</option>
            {vehicles?.items.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.year} {vehicle.make} {vehicle.model} · {vehicle.stockNo}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <FieldSelect value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as AppointmentKind })}>
              {(Object.keys(kindMeta) as AppointmentKind[]).map((key) => (
                <option key={key} value={key}>
                  {kindMeta[key].label}
                </option>
              ))}
            </FieldSelect>
          </Field>
          <Field label="Length">
            <FieldSelect value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })}>
              {[15, 30, 45, 60, 90].map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} min
                </option>
              ))}
            </FieldSelect>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <FieldInput required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Time">
            <FieldInput required type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          </Field>
        </div>
        <p className="-mt-1 text-[12px] leading-relaxed text-muted">
          A reminder is queued before the visit when this lead has a phone or email. Set the lead time in Settings.
        </p>
        <Field label="Status">
          <FieldSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AppointmentStatus })}>
            {(Object.keys(statusMeta) as AppointmentStatus[]).map((key) => (
              <option key={key} value={key}>
                {statusMeta[key].label}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <Field label="Notes">
          <FieldTextarea placeholder="Trade details, pickup time, who is coming" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        {(error || save.error?.message) && <p role="alert" className="text-[13px] text-danger">{error || save.error?.message}</p>}
      </form>
    </Dialog>
  )
}

// Online booking: a public link that shows the lot's real open test-drive
// times. A booking lands in this list as a scheduled appointment, with a lead
// and a task to confirm.

interface BookingDraft {
  active: boolean
  timezone: string
  weekdays: number[]
  startMin: number
  endMin: number
  slotMin: number
  leadMin: number
  daysAhead: number
  reminderHours: number
}

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const TIME_CHOICES = Array.from({ length: 37 }, (_, index) => 6 * 60 + index * 30)
const START_CHOICES = TIME_CHOICES.filter((minute) => minute < 24 * 60)

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || BOOKING_DEFAULTS.timezone
  } catch {
    return BOOKING_DEFAULTS.timezone
  }
}

function draftFromBooking(booking: BookingPage | null, workspaceReminderHours = BOOKING_DEFAULTS.reminderHours): BookingDraft {
  if (!booking) {
    return {
      active: true,
      timezone: browserTimezone(),
      weekdays: [...BOOKING_DEFAULTS.weekdays],
      startMin: BOOKING_DEFAULTS.startMin,
      endMin: BOOKING_DEFAULTS.endMin,
      slotMin: BOOKING_DEFAULTS.slotMin,
      leadMin: BOOKING_DEFAULTS.leadMin,
      daysAhead: BOOKING_DEFAULTS.daysAhead,
      reminderHours: workspaceReminderHours,
    }
  }
  return {
    active: booking.active,
    timezone: booking.timezone,
    weekdays: booking.weekdays,
    startMin: booking.startMin,
    endMin: booking.endMin,
    slotMin: booking.slotMin,
    leadMin: booking.leadMin,
    daysAhead: booking.daysAhead,
    reminderHours: booking.reminderHours,
  }
}

function leadLabel(minutes: number): string {
  if (minutes === 0) return 'Any time, even now'
  if (minutes < 60) return `${minutes} minutes`
  if (minutes < 1440) return `${Math.round(minutes / 60)} hour${minutes >= 120 ? 's' : ''}`
  const days = Math.round(minutes / 1440)
  return `${days} day${days === 1 ? '' : 's'}`
}

function BookingDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const { data, isLoading } = useBookingPage(open)
  const { data: me } = useMe()
  const booking = data?.booking ?? null
  const workspaceReminderHours = me?.workspace.reminderHours ?? BOOKING_DEFAULTS.reminderHours
  const [draft, setDraft] = useState<BookingDraft>(() => draftFromBooking(null))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setDraft(draftFromBooking(data?.booking ?? null, workspaceReminderHours))
    setError('')
  }, [open, data?.booking?.token, data?.booking?.updatedAt, workspaceReminderHours])

  const save = useApiMutation<BookingDraft, { booking: BookingPage }>(
    (input) =>
      api<{ booking: BookingPage }>('/booking', {
        method: 'PUT',
        json: {
          active: input.active,
          timezone: input.timezone,
          weekdays: input.weekdays,
          startMin: input.startMin,
          endMin: input.endMin,
          slotMin: input.slotMin,
          leadMin: input.leadMin,
          daysAhead: input.daysAhead,
        },
      }),
    ['booking-page'],
    {
      onSuccess: (result) => {
        setDraft(draftFromBooking(result.booking))
        toast(booking ? 'Booking page saved' : 'Booking link is live')
      },
    },
  )

  const update = <K extends keyof BookingDraft>(key: K, value: BookingDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))

  const link = booking && typeof window !== 'undefined' ? `${window.location.origin}/book/${booking.token}` : ''
  const zoneChoices = [...new Set<string>([draft.timezone, ...TIMEZONE_OPTIONS])]
  const startChoices = START_CHOICES.includes(draft.startMin) ? START_CHOICES : [...START_CHOICES, draft.startMin].sort((a, b) => a - b)
  const endChoices = TIME_CHOICES.includes(draft.endMin) ? TIME_CHOICES : [...TIME_CHOICES, draft.endMin].sort((a, b) => a - b)
  const leadChoices = [...new Set<number>([...LEAD_OPTIONS, draft.leadMin])].sort((a, b) => a - b)

  function copyLink() {
    if (!link) return
    void navigator.clipboard.writeText(link).then(
      () => toast('Booking link copied'),
      () => toast('Copy failed. Select the link by hand.', 'danger'),
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.weekdays.length) {
      setError('Pick at least one day for test drives.')
      return
    }
    setError('')
    save.mutate(draft)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Booking link"
      description="A public page with your real open test-drive times."
      width={560}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" type="submit" form="booking-form" loading={save.isPending}>
            {booking ? 'Save settings' : 'Create booking link'}
          </Button>
        </>
      }
    >
      {isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-16 rounded-card" />
          ))}
        </div>
      ) : (
        <form id="booking-form" onSubmit={submit} className="grid gap-5">
          {booking ? (
            <div className="rounded-card border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-medium text-muted">Send this link to buyers</p>
                <Badge tone={booking.active ? 'success' : 'neutral'} dot>
                  {booking.active ? 'Open' : 'Closed'}
                </Badge>
              </div>
              <p className="mt-2 truncate rounded-control bg-surface px-3 py-2 font-mono text-[12px] text-muted">{link}</p>
              <div className="mt-2 flex items-center gap-2">
                <Button size="sm" onClick={copyLink}>
                  <Copy />
                  Copy link
                </Button>
                <Button size="sm" onClick={() => window.open(link, '_blank', 'noopener,noreferrer')}>
                  <ExternalLink />
                  Open page
                </Button>
              </div>
            </div>
          ) : (
            <p className="rounded-control bg-accent-soft/50 px-3 py-2 text-[12.5px] text-fg">
              Create the link once. Set your open hours, then send it to buyers or add it to your site.
            </p>
          )}

          <label className="flex items-start gap-2.5 rounded-control border border-line bg-surface px-3 py-2.5">
            <Checkbox checked={draft.active} onChange={(event) => update('active', event.target.checked)} className="mt-0.5" />
            <span>
              <span className="block text-[13px] font-medium">Take bookings from the page</span>
              <span className="mt-0.5 block text-[12px] text-muted">When this is off, the link says the page is closed.</span>
            </span>
          </label>

          <div>
            <p className="text-[13px] font-medium text-fg">Days you take test drives</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {WEEKDAY_ORDER.map((day) => {
                const on = draft.weekdays.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      update('weekdays', on ? draft.weekdays.filter((value) => value !== day) : [...draft.weekdays, day].sort())
                    }
                    className={cx(
                      'h-8 rounded-tile border px-2.5 text-[12.5px] font-medium transition-colors',
                      on ? 'border-fg bg-fg text-white' : 'border-line-strong bg-surface text-muted hover:bg-surface-2',
                    )}
                  >
                    {WEEKDAY_LABELS[day]}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Open from">
              <FieldSelect value={draft.startMin} onChange={(event) => update('startMin', Number(event.target.value))}>
                {startChoices.map((minute) => (
                  <option key={minute} value={minute}>
                    {minuteLabel(minute)}
                  </option>
                ))}
              </FieldSelect>
            </Field>
            <Field label="Close at">
              <FieldSelect value={draft.endMin} onChange={(event) => update('endMin', Number(event.target.value))}>
                {endChoices.map((minute) => (
                  <option key={minute} value={minute}>
                    {minuteLabel(minute)}
                  </option>
                ))}
              </FieldSelect>
            </Field>
            <Field label="One appointment is" hint="The page offers slots of this length.">
              <FieldSelect value={draft.slotMin} onChange={(event) => update('slotMin', Number(event.target.value))}>
                {SLOT_OPTIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} min
                  </option>
                ))}
              </FieldSelect>
            </Field>
            <Field label="Show days ahead" hint="How far the link looks forward.">
              <FieldInput
                type="number"
                min={1}
                max={60}
                value={draft.daysAhead}
                onChange={(event) => update('daysAhead', Math.max(1, Math.min(60, Number(event.target.value) || 1)))}
              />
            </Field>
            <Field label="Notice needed">
              <FieldSelect value={draft.leadMin} onChange={(event) => update('leadMin', Number(event.target.value))}>
                {leadChoices.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {leadLabel(minutes)}
                  </option>
                ))}
              </FieldSelect>
            </Field>
            <Field label="Time zone" hint={`Times show as ${timezoneLabel(draft.timezone)}.`}>
              <FieldSelect value={draft.timezone} onChange={(event) => update('timezone', event.target.value)}>
                {zoneChoices.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replace(/_/g, ' ')}
                  </option>
                ))}
              </FieldSelect>
            </Field>
          </div>

          <p className="rounded-control bg-surface-2/40 px-3 py-2 text-[12.5px] text-muted">
            Reminder:{' '}
            <span className="font-medium text-fg">
              {reminderSettingLabel(draft.reminderHours)}
            </span>
            . Change the lead time in Settings.
          </p>

          <p className="text-[12px] leading-relaxed text-muted">
            A booking lands here as scheduled. It also opens a lead, a task to confirm the time, and a reminder queued for
            the buyer before the drive, so nothing is promised until someone calls the buyer back.
          </p>

          {(error || save.error?.message) && <p role="alert" className="text-[13px] text-danger">{error || save.error?.message}</p>}
        </form>
      )}
    </Dialog>
  )
}
