import { Hono } from 'hono'

import { privateJson } from '../auth'
import {
  hueFor,
  id,
  mapBookingPage,
  now,
  requireDb,
} from '../db'
import type { AppContext } from '../env'
import {
  BOOKING_DEFAULTS,
  DAY_MS,
  REMINDER_OPTIONS,
  SLOT_OPTIONS,
  bookingDealStep,
  buildBookingDays,
  openSlot,
  slotLabel,
  validTimezone,
  type BookingRules,
  type BusyAppointment,
} from '../../shared/booking'
import type { BookingPage, PublicBookingPage } from '../../shared/types'
import { cancelOwnerReminders, queueReminder, rescheduleReminders } from '../reminders'

// A public booking page for each workspace. The owner sets the open hours; a
// visitor picks an open test-drive slot and leaves a name and a phone or email.
// The booking becomes a real appointment, a lead and a task to confirm.
//
// The page is public on purpose, so the token is the only key. It can read the
// open times and the available stock, and write one booking. The rate limit is
// per isolate, like the login throttle.

export const booking = new Hono<AppContext>()
export const publicBooking = new Hono<AppContext>()

publicBooking.use('*', requireDb)

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const int = (value: unknown, fallback = 0) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? n : fallback
}
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const step = (minutes: number) => Math.round(minutes / 15) * 15
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function loadBooking(db: D1Database, owner: string): Promise<BookingPage | null> {
  const row = await db.prepare(`SELECT * FROM booking_settings WHERE owner_sub = ?`).bind(owner).first()
  return row ? mapBookingPage(row as Record<string, unknown>) : null
}

// Settings for the owner.

booking.get('/', async (c) => {
  return privateJson(c, { booking: await loadBooking(c.get('db'), c.get('user').sub) })
})

booking.put('/', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const existing = await loadBooking(db, owner)
  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))

  const timezone = str(body.timezone, 64) || existing?.timezone || BOOKING_DEFAULTS.timezone
  if (!validTimezone(timezone)) return c.json({ error: 'Pick a valid time zone.' }, 400)

  const rawWeekdays = body.weekdays === undefined ? (existing?.weekdays ?? BOOKING_DEFAULTS.weekdays) : body.weekdays
  if (!Array.isArray(rawWeekdays)) return c.json({ error: 'Pick the days you take test drives.' }, 400)
  const weekdays = [...new Set(rawWeekdays.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort()
  if (weekdays.length === 0) return c.json({ error: 'Pick at least one day for test drives.' }, 400)

  const slotMin = SLOT_OPTIONS.includes(Number(body.slotMin) as (typeof SLOT_OPTIONS)[number])
    ? Number(body.slotMin)
    : (existing?.slotMin ?? BOOKING_DEFAULTS.slotMin)
  const startMin = clamp(step(int(body.startMin, existing?.startMin ?? BOOKING_DEFAULTS.startMin)), 0, 1425)
  const endMin = clamp(step(int(body.endMin, existing?.endMin ?? BOOKING_DEFAULTS.endMin)), 15, 1440)
  if (endMin - startMin < slotMin) return c.json({ error: 'The closing time must leave room for one appointment.' }, 400)

  const leadMin = clamp(step(int(body.leadMin, existing?.leadMin ?? BOOKING_DEFAULTS.leadMin)), 0, 10_080)
  const daysAhead = clamp(int(body.daysAhead, existing?.daysAhead ?? BOOKING_DEFAULTS.daysAhead), 1, 60)
  const previousReminderHours = existing?.reminderHours ?? BOOKING_DEFAULTS.reminderHours
  const reminderHours = REMINDER_OPTIONS.includes(Number(body.reminderHours) as (typeof REMINDER_OPTIONS)[number])
    ? Number(body.reminderHours)
    : previousReminderHours
  const active = body.active === undefined ? (existing?.active ?? true) : Boolean(body.active)

  const token = existing?.token ?? crypto.randomUUID().replace(/-/g, '')
  const t = now()
  await db
    .prepare(
      `INSERT INTO booking_settings (owner_sub, token, active, timezone, weekdays, start_min, end_min, slot_min, lead_min, days_ahead, reminder_hours, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (owner_sub) DO UPDATE SET
         active = excluded.active,
         timezone = excluded.timezone,
         weekdays = excluded.weekdays,
         start_min = excluded.start_min,
         end_min = excluded.end_min,
         slot_min = excluded.slot_min,
         lead_min = excluded.lead_min,
         days_ahead = excluded.days_ahead,
         reminder_hours = excluded.reminder_hours,
         updated_at = excluded.updated_at`,
    )
    .bind(owner, token, active ? 1 : 0, timezone, JSON.stringify(weekdays), startMin, endMin, slotMin, leadMin, daysAhead, reminderHours, t, t)
    .run()

  // The setting covers drives already on the calendar: off cancels what is
  // waiting, and a new lead time moves every future reminder.
  if (reminderHours !== previousReminderHours) {
    if (reminderHours === 0) await cancelOwnerReminders(db, owner)
    else await rescheduleReminders(db, owner)
  }

  const saved = await loadBooking(db, owner)
  return privateJson(c, { booking: saved })
})

async function bookingFor(db: D1Database, token: string) {
  if (!token || token.length > 80) return null
  const row = await db.prepare(`SELECT * FROM booking_settings WHERE token = ?`).bind(token).first<Record<string, unknown>>()
  if (!row) return null
  return { page: mapBookingPage(row), owner: String(row.owner_sub) }
}

interface Availability {
  businessName: string
  days: PublicBookingPage['days']
  vehicles: PublicBookingPage['vehicles']
}

async function availabilityFor(db: D1Database, owner: string, page: BookingPage): Promise<Availability> {
  const from = now() - 2 * DAY_MS
  const to = now() + (page.daysAhead + 1) * DAY_MS
  const [busy, vehicles, workspace] = await db.batch([
    db
      .prepare(
        `SELECT starts_at, duration_min FROM appointments
         WHERE owner_sub = ? AND status != 'canceled' AND starts_at >= ? AND starts_at < ?
         ORDER BY starts_at ASC LIMIT 500`,
      )
      .bind(owner, from, to),
    db
      .prepare(
        `SELECT id, year, make, model, trim, price FROM vehicles
         WHERE owner_sub = ? AND status = 'available'
         ORDER BY created_at DESC LIMIT 50`,
      )
      .bind(owner),
    db.prepare(`SELECT name FROM workspaces WHERE owner_sub = ?`).bind(owner),
  ])

  const booked: BusyAppointment[] = (busy.results as Record<string, unknown>[]).map((row) => ({
    startsAt: Number(row.starts_at),
    durationMin: Number(row.duration_min ?? 45),
  }))
  const rules: BookingRules = {
    timezone: page.timezone,
    weekdays: page.weekdays,
    startMin: page.startMin,
    endMin: page.endMin,
    slotMin: page.slotMin,
    leadMin: page.leadMin,
    daysAhead: page.daysAhead,
    reminderHours: page.reminderHours,
  }
  return {
    businessName: String((workspace.results[0] as { name?: string } | undefined)?.name ?? 'the dealership'),
    days: buildBookingDays(rules, now(), booked),
    vehicles: (vehicles.results as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      label: [row.year, row.make, row.model, row.trim].filter(Boolean).join(' '),
      price: Number(row.price ?? 0),
    })),
  }
}

publicBooking.get('/:token', async (c) => {
  c.header('Cache-Control', 'no-store')
  const found = await bookingFor(c.get('db'), c.req.param('token'))
  if (!found) return c.json({ error: 'This booking page does not exist.' }, 404)
  if (!found.page.active) return c.json({ error: 'This booking page is closed.' }, 404)
  const availability = await availabilityFor(c.get('db'), found.owner, found.page)
  const body: PublicBookingPage = {
    businessName: availability.businessName,
    timezone: found.page.timezone,
    slotMin: found.page.slotMin,
    days: availability.days,
    vehicles: availability.vehicles,
  }
  return c.json(body)
})

// A small in-memory brake on junk bookings. Each isolate keeps its own count.
const posts = new Map<string, { count: number; resetAt: number }>()
const POST_LIMIT = 6
const POST_WINDOW_MS = 10 * 60 * 1000

function tooManyPosts(key: string, limit = POST_LIMIT): boolean {
  const entry = posts.get(key)
  if (!entry || entry.resetAt <= Date.now()) return false
  return entry.count >= limit
}

function notePost(key: string): void {
  const t = Date.now()
  const entry = posts.get(key)
  if (!entry || entry.resetAt <= t) posts.set(key, { count: 1, resetAt: t + POST_WINDOW_MS })
  else entry.count += 1
  if (posts.size > 5000) {
    for (const [stored, value] of posts) if (value.resetAt <= t) posts.delete(stored)
  }
}

publicBooking.post('/:token', async (c) => {
  c.header('Cache-Control', 'no-store')
  const db = c.get('db')
  const found = await bookingFor(db, c.req.param('token'))
  if (!found) return c.json({ error: 'This booking page does not exist.' }, 404)
  if (!found.page.active) return c.json({ error: 'This booking page is closed.' }, 403)

  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const name = str(body.name, 80)
  const phone = str(body.phone, 40)
  const email = str(body.email, 120)
  const startsAt = Math.round(Number(body.startsAt))
  const vehicleId = str(body.vehicleId, 80) || null

  if (!name) return c.json({ error: 'Add your name.' }, 400)
  if (!phone && !email) return c.json({ error: 'Add a phone number or an email so the lot can confirm.' }, 400)
  if (phone && phone.replace(/\D/g, '').length < 7) return c.json({ error: 'Enter a valid phone number.' }, 400)
  if (email && !EMAIL.test(email)) return c.json({ error: 'Enter a valid email address.' }, 400)
  if (!Number.isFinite(startsAt) || startsAt <= 0) return c.json({ error: 'Pick a time.' }, 400)

  // A host that does not pass the caller's address gets a looser limit on the
  // lot, so one busy Saturday cannot lock the page. The last forwarded address
  // is the one the nearest proxy added; a client can write the first value.
  const forwarded = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()
  const ip = forwarded && forwarded.length <= 45 && /^[\d.a-fA-F:]+$/.test(forwarded) ? forwarded : null
  const throttleKey = `${found.page.token}|${ip ?? 'shared'}`
  if (tooManyPosts(throttleKey, ip ? POST_LIMIT : POST_LIMIT * 5)) {
    return c.json({ error: 'Too many bookings from this browser. Wait a few minutes and try again.' }, 429)
  }

  const availability = await availabilityFor(db, found.owner, found.page)
  const chosen = vehicleId ? availability.vehicles.find((vehicle) => vehicle.id === vehicleId) : undefined
  if (vehicleId && !chosen) return c.json({ error: 'Pick a car from the list.' }, 400)
  if (!openSlot(availability.days, startsAt)) {
    return c.json({ error: 'That time is no longer open. Pick another one.' }, 409)
  }

  const owner = found.owner
  const t = now()
  const appointmentId = id()
  const contactId = id()
  const dealId = id()
  const vehicleLabel = chosen?.label ?? null
  const notes = `Booked online${vehicleLabel ? ` in the ${vehicleLabel}` : ''}.`

  // Match a lead the lot already has, by email or phone, so a repeat customer
  // does not get a second card.
  const match: string[] = []
  const matchBinds: unknown[] = [owner]
  if (email) {
    match.push(`LOWER(email) = LOWER(?)`)
    matchBinds.push(email)
  }
  if (phone) {
    match.push(`phone = ?`)
    matchBinds.push(phone)
  }
  const existingContact = await db
    .prepare(`SELECT id, first_name, last_name FROM contacts WHERE owner_sub = ? AND (${match.join(' OR ')}) LIMIT 1`)
    .bind(...matchBinds)
    .first<{ id: string; first_name: string; last_name: string }>()
  const leadId = existingContact?.id ?? contactId

  // The guarded insert is the last check against a double booking: it writes
  // only if no other appointment overlaps this slot.
  const inserted = await db
    .prepare(
      `INSERT INTO appointments (id, owner_sub, contact_id, vehicle_id, kind, starts_at, duration_min, status, notes, created_at)
       SELECT ?, ?, ?, ?, 'test_drive', ?, ?, 'scheduled', ?, ?
       WHERE NOT EXISTS (
         SELECT 1 FROM appointments
         WHERE owner_sub = ? AND status != 'canceled'
           AND starts_at < ? + ? * 60000
           AND starts_at + duration_min * 60000 > ?
       )`,
    )
    .bind(
      appointmentId,
      owner,
      leadId,
      chosen?.id ?? null,
      startsAt,
      found.page.slotMin,
      notes,
      t,
      owner,
      startsAt,
      found.page.slotMin,
      startsAt,
    )
    .run()
  if (!inserted.meta.changes) {
    return c.json({ error: 'That time was just taken. Pick another one.' }, 409)
  }
  notePost(throttleKey)

  const [first, ...rest] = name.split(/\s+/)
  const last = rest.join(' ')

  if (existingContact) {
    await db.prepare(`UPDATE contacts SET last_activity_at = ? WHERE owner_sub = ? AND id = ?`).bind(t, owner, leadId).run()
  } else {
    await db
      .prepare(
        `INSERT INTO contacts (id, owner_sub, first_name, last_name, email, phone, status, source, interest, hue, last_activity_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'lead', 'website', ?, ?, ?, ?, ?)`,
      )
      .bind(contactId, owner, first, last, email || null, phone || null, vehicleLabel, hueFor(first + last), t, t, t)
      .run()
  }

  // Keep the pipeline in step: open a card at Appointment set, or move a new
  // one forward. A deal already further along is left alone, and a repeat
  // buyer whose old deals are sold or lost gets a fresh card.
  const existingDeal = await db
    .prepare(
      `SELECT id, stage FROM deals WHERE owner_sub = ? AND contact_id = ? AND stage NOT IN ('sold', 'lost')
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(owner, leadId)
    .first<{ id: string; stage: string }>()
  const dealStep = bookingDealStep(existingDeal?.stage)

  if (dealStep === 'create') {
    await db
      .prepare(
        `INSERT INTO deals (id, owner_sub, title, contact_id, vehicle_id, value, stage, position, trade_in_value, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'appointment', 0, 0, ?, ?)`,
      )
      .bind(dealId, owner, `${first} ${last}`.trim(), leadId, chosen?.id ?? null, chosen?.price ?? 0, t, t)
      .run()
  } else if (dealStep === 'advance' && existingDeal) {
    await db
      .prepare(
        `UPDATE deals SET stage = 'appointment', vehicle_id = COALESCE(vehicle_id, ?), updated_at = ? WHERE owner_sub = ? AND id = ?`,
      )
      .bind(chosen?.id ?? null, t, owner, existingDeal.id)
      .run()
  }
  const dealForTask = existingDeal?.id ?? dealId

  await db.batch([
    db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, created_at) VALUES (?, ?, 'note', ?, ?, ?, ?)`)
      .bind(
        id(),
        owner,
        `Booked a test drive online for ${slotLabel(startsAt, found.page.timezone)}${vehicleLabel ? ` in the ${vehicleLabel}` : ''}.`,
        leadId,
        dealForTask,
        t,
      ),
    db
      .prepare(`INSERT INTO tasks (id, owner_sub, title, due_at, contact_id, deal_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(id(), owner, `Confirm the online test drive with ${name}.`.slice(0, 160), t + 2 * 3_600_000, leadId, dealForTask, t),
  ])

  const reminderAt = await queueReminder(db, owner, appointmentId, found.page.timezone)

  return c.json(
    {
      ok: true,
      appointmentId,
      contactId: leadId,
      startsAt,
      reminderAt,
      businessName: availability.businessName,
      timezone: found.page.timezone,
    },
    201,
  )
})
