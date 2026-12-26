import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarDays, Car, CheckCircle2, Clock, Phone, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'

import { Button, Card, Field, Input, Select, Spinner, useFieldId } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { cx } from '../lib/cx'
import { slotLabel, timezoneLabel } from '../../shared/booking'
import type { PublicBookingPage } from '../../shared/types'

// The public booking page. It shows the lot's real open test-drive times and
// writes one appointment. No account, no session; the token in the URL names
// the lot.

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

function FieldInput(props: React.ComponentPropsWithoutRef<typeof Input>) {
  const id = useFieldId()
  return <Input id={id} {...props} />
}

function FieldSelect(props: React.ComponentPropsWithoutRef<typeof Select>) {
  const id = useFieldId()
  return <Select id={id} {...props} />
}

function dayName(ts: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(new Date(ts))
}

function dayNumber(ts: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: 'short', day: 'numeric' }).format(new Date(ts))
}

function timeText(ts: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(new Date(ts))
}

export function Booking() {
  const { token = '' } = useParams()
  const query = useQuery<PublicBookingPage, ApiError>({
    queryKey: ['public-booking', token],
    queryFn: () => api<PublicBookingPage>(`/public/booking/${encodeURIComponent(token)}`),
    retry: false,
  })
  const page = query.data

  const openDays = useMemo(() => (page?.days ?? []).filter((day) => day.slots.length > 0), [page])
  const [selectedDate, setSelectedDate] = useState('')
  const [startsAt, setStartsAt] = useState<number | null>(null)
  const [form, setForm] = useState({ name: '', phone: '', email: '', vehicleId: '' })
  const [formError, setFormError] = useState('')
  const [booked, setBooked] = useState<{ startsAt: number; vehicleLabel: string | null; confirmBy: 'phone' | 'email' } | null>(null)

  useEffect(() => {
    if (!openDays.length) {
      setSelectedDate('')
      setStartsAt(null)
      return
    }
    if (!openDays.some((day) => day.date === selectedDate)) {
      setSelectedDate(openDays[0].date)
      setStartsAt(null)
    }
  }, [openDays, selectedDate])

  const book = useMutation({
    mutationFn: (input: { startsAt: number; name: string; phone: string; email: string; vehicleId: string | null }) =>
      api<{ appointmentId: string; startsAt: number; businessName: string }>(
        `/public/booking/${encodeURIComponent(token)}`,
        { method: 'POST', json: input },
      ),
    onSuccess: async (result, input) => {
      const vehicleLabel = page?.vehicles.find((vehicle) => vehicle.id === input.vehicleId)?.label ?? null
      setBooked({ startsAt: result.startsAt, vehicleLabel, confirmBy: input.phone ? 'phone' : 'email' })
      setForm({ name: '', phone: '', email: '', vehicleId: '' })
      setStartsAt(null)
      await query.refetch()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    setFormError('')
    if (!startsAt) {
      setFormError('Pick a time first.')
      return
    }
    if (!form.name.trim()) {
      setFormError('Add your name.')
      return
    }
    if (!form.phone.trim() && !form.email.trim()) {
      setFormError('Add a phone number or an email so the lot can confirm.')
      return
    }
    book.mutate({
      startsAt,
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      vehicleId: form.vehicleId || null,
    })
  }

  if (query.isLoading) {
    return (
      <div className="grid min-h-full place-items-center py-20">
        <Spinner />
      </div>
    )
  }

  if (query.error || !page) {
    return (
      <div className="grid min-h-full place-items-center px-4 py-16">
        <Card className="w-full max-w-[460px] p-8 text-center">
          <div className="mx-auto grid size-11 place-items-center rounded-card bg-surface-2 text-muted">
            <CalendarDays />
          </div>
          <h1 className="mt-4 text-[18px] font-semibold">Booking is not open</h1>
          <p className="mt-1 text-[13.5px] text-muted">{query.error?.message ?? 'This link does not work.'}</p>
          <p className="mt-4 text-[12.5px] text-faint">Please call the dealership to book a test drive.</p>
        </Card>
      </div>
    )
  }

  const activeDay = openDays.find((day) => day.date === selectedDate) ?? openDays[0]

  return (
    <div className="min-h-full bg-bg px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-[1000px]">
        <header className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-[9px] bg-fg text-white">
              <Car className="size-4" />
            </span>
            <span className="text-[13px] font-semibold tracking-[-0.01em]">Pitlane CRM</span>
          </div>
          <p className="text-[12px] text-faint">Online booking</p>
        </header>

        <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
          <Card className="overflow-hidden">
            <div className="border-b border-line bg-surface-2/40 px-5 py-5 sm:px-6">
              <p className="text-[12.5px] font-medium text-muted">Book a test drive</p>
              <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.02em]">{page.businessName}</h1>
              <p className="mt-1 text-[13px] text-muted">Pick an open time. It takes less than a minute.</p>
            </div>

            <div className="p-5 sm:p-6">
              {booked ? (
                <div className="py-4 text-center">
                  <div className="mx-auto grid size-12 place-items-center rounded-full bg-success-soft text-success">
                    <CheckCircle2 className="size-6" />
                  </div>
                  <h2 className="mt-4 text-[20px] font-semibold tracking-[-0.01em]">You are booked</h2>
                  <p className="mt-1.5 text-[14px] font-medium">{slotLabel(booked.startsAt, page.timezone)}</p>
                  {booked.vehicleLabel && <p className="mt-1 text-[13px] text-muted">{booked.vehicleLabel}</p>}
                  <p className="mx-auto mt-4 max-w-[360px] text-[13px] leading-relaxed text-muted">
                    A teammate at {page.businessName} will {booked.confirmBy === 'phone' ? 'call you' : 'email you'} to confirm
                    the time. The slot is held on the calendar until then.
                  </p>
                  <Button className="mt-6" onClick={() => setBooked(null)}>
                    <CalendarDays />
                    Book another time
                  </Button>
                </div>
              ) : openDays.length === 0 || !activeDay ? (
                <div className="py-8 text-center">
                  <div className="mx-auto grid size-11 place-items-center rounded-card bg-surface-2 text-muted">
                    <Clock />
                  </div>
                  <h2 className="mt-3 text-[16px] font-semibold">No open times right now</h2>
                  <p className="mx-auto mt-1 max-w-[320px] text-[13px] text-muted">
                    Every slot in the next {page.days.length} days is taken or closed. Call the dealership and the team will
                    find a time.
                  </p>
                </div>
              ) : (
                <form onSubmit={submit}>
                  <p className="text-[13px] font-medium">1. Pick a day</p>
                  <div className="scrollbar-thin mt-2 flex gap-2 overflow-x-auto pb-1">
                    {openDays.map((day) => {
                      const first = day.slots[0]
                      const selected = day.date === activeDay.date
                      return (
                        <button
                          key={day.date}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedDate(day.date)
                            setStartsAt(null)
                            setFormError('')
                          }}
                          className={cx(
                            'flex h-[58px] w-[72px] shrink-0 flex-col items-center justify-center rounded-card border text-center transition-colors',
                            selected
                              ? 'border-fg bg-fg text-white'
                              : 'border-line-strong bg-surface text-fg hover:bg-surface-2',
                          )}
                        >
                          <span className={cx('text-[11px] font-medium uppercase tracking-wide', selected ? 'text-white/70' : 'text-faint')}>
                            {dayName(first, page.timezone)}
                          </span>
                          <span className="mt-0.5 text-[13px] font-semibold">{dayNumber(first, page.timezone)}</span>
                        </button>
                      )
                    })}
                  </div>

                  <p className="mt-5 text-[13px] font-medium">2. Pick a time</p>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {activeDay.slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        aria-pressed={startsAt === slot}
                        onClick={() => {
                          setStartsAt(slot)
                          setFormError('')
                        }}
                        className={cx(
                          'h-9 rounded-control border text-[13px] font-medium tabular-nums transition-colors',
                          startsAt === slot
                            ? 'border-fg bg-fg text-white'
                            : 'border-line-strong bg-surface text-fg hover:bg-surface-2',
                        )}
                      >
                        {timeText(slot, page.timezone)}
                      </button>
                    ))}
                  </div>

                  <div className="mt-6 border-t border-line pt-5">
                    <p className="text-[13px] font-medium">3. Your details</p>
                    {startsAt && (
                      <p className="mt-2 rounded-control bg-accent-soft/60 px-3 py-2 text-[12.5px] font-medium text-fg">
                        {slotLabel(startsAt, page.timezone)} · {page.slotMin} minutes
                      </p>
                    )}
                    <div className="mt-3 grid gap-3">
                      <Field label="Name">
                        <FieldInput
                          required
                          autoComplete="name"
                          value={form.name}
                          onChange={(event) => setForm({ ...form, name: event.target.value })}
                          placeholder="Your name"
                          maxLength={80}
                        />
                      </Field>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Phone">
                          <FieldInput
                            type="tel"
                            autoComplete="tel"
                            value={form.phone}
                            onChange={(event) => setForm({ ...form, phone: event.target.value })}
                            placeholder="555-0142"
                            maxLength={40}
                          />
                        </Field>
                        <Field label="Email">
                          <FieldInput
                            type="email"
                            autoComplete="email"
                            value={form.email}
                            onChange={(event) => setForm({ ...form, email: event.target.value })}
                            placeholder="you@example.com"
                            maxLength={120}
                          />
                        </Field>
                      </div>
                      <Field label="Car you want to drive">
                        <FieldSelect
                          value={form.vehicleId}
                          onChange={(event) => setForm({ ...form, vehicleId: event.target.value })}
                        >
                          <option value="">Any car on the lot</option>
                          {page.vehicles.map((vehicle) => (
                            <option key={vehicle.id} value={vehicle.id}>
                              {vehicle.label} · {money.format(vehicle.price)}
                            </option>
                          ))}
                        </FieldSelect>
                      </Field>
                    </div>
                    <p className="mt-2 text-[11.5px] text-faint">A phone number or an email is enough. The lot uses it to confirm.</p>

                    {(formError || book.error?.message) && (
                      <p role="alert" className="mt-3 text-[13px] text-danger">{formError || book.error?.message}</p>
                    )}

                    <Button
                      variant="primary"
                      type="submit"
                      className="mt-4 w-full"
                      loading={book.isPending}
                      disabled={!startsAt || !form.name.trim() || (!form.phone.trim() && !form.email.trim())}
                    >
                      <CalendarDays />
                      {startsAt ? `Book ${timeText(startsAt, page.timezone)}` : 'Pick a time first'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </Card>

          <aside className="flex flex-col gap-3">
            <Card className="p-5">
              <h2 className="text-[14px] font-semibold">What happens next</h2>
              <ul className="mt-3 flex flex-col gap-3 text-[12.5px] leading-relaxed text-muted">
                <li className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  The slot is held on the lot's calendar.
                </li>
                <li className="flex gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0 text-faint" />
                  A teammate calls or emails you to confirm.
                </li>
                <li className="flex gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-faint" />
                  No account and no payment are needed.
                </li>
              </ul>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 text-[12.5px] text-muted">
                <Clock className="size-4" />
                {page.slotMin} minutes per test drive
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-faint">
                Times show as {timezoneLabel(page.timezone)}. Open days are set by the lot, so a time only appears when a bay
                is free.
              </p>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  )
}
