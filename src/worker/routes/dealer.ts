import { Hono } from 'hono'

import { privateJson } from '../auth'
import {
  APPOINTMENT_SELECT,
  CONVERSATION_SELECT,
  id,
  mapAppointment,
  mapAutomation,
  mapConversation,
  mapMessage,
  mapReview,
  mapVehicle,
  now,
  REVIEW_SELECT,
} from '../db'
import type { AppContext } from '../env'
import { validTimezone } from '../../shared/booking'
import { deleteReminders, queueReminder, releaseDueReminders } from '../reminders'
import { VEHICLE_STATUSES, type AutomationStep } from '../../shared/types'

// Endpoints for the dealership surfaces: shared inbox, inventory, appointments,
// follow-up automations and reputation.

export const dealer = new Hono<AppContext>()

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const nullable = (value: unknown, max = 200) => {
  const clean = str(value, max)
  return clean || null
}
const int = (value: unknown, fallback = 0) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? n : fallback
}

// Inbox

dealer.get('/inbox', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await releaseDueReminders(db, owner)
  const q = (c.req.query('q') ?? '').trim()
  const rows = q
    ? await db
        .prepare(`${CONVERSATION_SELECT} WHERE cv.owner_sub = ? AND (ct.first_name || ' ' || ct.last_name LIKE ? OR cv.last_message LIKE ?) ORDER BY cv.last_message_at DESC LIMIT 100`)
        .bind(owner, `%${q.replace(/[%_]/g, '')}%`, `%${q.replace(/[%_]/g, '')}%`)
        .all()
    : await db.prepare(`${CONVERSATION_SELECT} WHERE cv.owner_sub = ? ORDER BY cv.last_message_at DESC LIMIT 100`).bind(owner).all()
  const items = (rows.results as Record<string, unknown>[]).map(mapConversation)
  return privateJson(c, { items, unread: items.reduce((sum, item) => sum + item.unread, 0) })
})

dealer.get('/inbox/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await releaseDueReminders(db, owner)
  const conversationId = c.req.param('id')
  const [conversation, messages] = await db.batch([
    db.prepare(`${CONVERSATION_SELECT} WHERE cv.owner_sub = ? AND cv.id = ?`).bind(owner, conversationId),
    db.prepare(`SELECT * FROM messages WHERE owner_sub = ? AND conversation_id = ? ORDER BY created_at ASC LIMIT 300`).bind(owner, conversationId),
  ])
  const row = conversation.results[0]
  if (!row) return c.json({ error: 'Not found.' }, 404)
  return privateJson(c, {
    conversation: mapConversation(row as Record<string, unknown>),
    messages: (messages.results as Record<string, unknown>[]).map(mapMessage),
  })
})

dealer.post('/inbox', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{ contactId?: string; channel?: string; body?: string }>()
  if (!input.contactId) return c.json({ error: 'Choose a lead.' }, 400)
  const contact = await db.prepare(`SELECT id, first_name, last_name FROM contacts WHERE owner_sub = ? AND id = ?`).bind(owner, input.contactId).first()
  if (!contact) return c.json({ error: 'Lead not found.' }, 404)
  const body = str(input.body, 2000)
  if (!body) return c.json({ error: 'Write a message.' }, 400)
  const channel = input.channel === 'email' ? 'email' : 'sms'
  const conversationId = id()
  const t = now()
  await db.batch([
    db
      .prepare(
        `INSERT INTO conversations (id, owner_sub, contact_id, channel, unread, last_message, last_message_at, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
      )
      .bind(conversationId, owner, input.contactId, channel, body, t, t),
    db
      .prepare(`INSERT INTO messages (id, owner_sub, conversation_id, direction, body, created_at) VALUES (?, ?, ?, 'out', ?, ?)`)
      .bind(id(), owner, conversationId, body, t),
    db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id(), owner, channel === 'email' ? 'email' : 'sms', body, input.contactId, t),
  ])
  const row = await db.prepare(`${CONVERSATION_SELECT} WHERE cv.owner_sub = ? AND cv.id = ?`).bind(owner, conversationId).first()
  return privateJson(c, { conversation: mapConversation(row as Record<string, unknown>) }, 201)
})

dealer.post('/inbox/:id/messages', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const conversationId = c.req.param('id')
  const { body: raw } = await c.req.json<{ body?: string }>()
  const body = str(raw, 2000)
  if (!body) return c.json({ error: 'Write a message.' }, 400)
  const conversation = await db
    .prepare(`SELECT id, contact_id, channel FROM conversations WHERE owner_sub = ? AND id = ?`)
    .bind(owner, conversationId)
    .first<{ id: string; contact_id: string; channel: string }>()
  if (!conversation) return c.json({ error: 'Not found.' }, 404)
  const t = now()
  await db.batch([
    db.prepare(`INSERT INTO messages (id, owner_sub, conversation_id, direction, body, created_at) VALUES (?, ?, ?, 'out', ?, ?)`).bind(id(), owner, conversationId, body, t),
    db.prepare(`UPDATE conversations SET last_message = ?, last_message_at = ?, unread = 0 WHERE owner_sub = ? AND id = ?`).bind(body, t, owner, conversationId),
    db.prepare(`UPDATE contacts SET last_activity_at = ? WHERE owner_sub = ? AND id = ?`).bind(t, owner, conversation.contact_id),
    db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id(), owner, conversation.channel === 'email' ? 'email' : 'sms', body, conversation.contact_id, t),
  ])
  const row = await db.prepare(`SELECT * FROM messages WHERE owner_sub = ? AND conversation_id = ? ORDER BY created_at DESC LIMIT 1`).bind(owner, conversationId).first()
  return privateJson(c, { message: mapMessage(row as Record<string, unknown>) }, 201)
})

dealer.patch('/inbox/:id', async (c) => {
  await c.get('db').prepare(`UPDATE conversations SET unread = 0 WHERE owner_sub = ? AND id = ?`).bind(c.get('user').sub, c.req.param('id')).run()
  return privateJson(c, { ok: true })
})

// Inventory

dealer.get('/vehicles', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const status = c.req.query('status')
  const where = ['owner_sub = ?']
  const binds: unknown[] = [owner]
  if (q) {
    where.push(`(make || ' ' || model LIKE ? OR stock_no LIKE ? OR vin LIKE ? OR year || ' ' || make || ' ' || model LIKE ?)`)
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like, like)
  }
  if (status && VEHICLE_STATUSES.some((s) => s.key === status)) {
    where.push('status = ?')
    binds.push(status)
  }
  const rows = await db
    .prepare(`SELECT * FROM vehicles WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 200`)
    .bind(...binds)
    .all()
  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map(mapVehicle) })
})

type VehicleInput = {
  stockNo?: string
  vin?: string | null
  year?: number | string
  make?: string
  model?: string
  trim?: string | null
  body?: string | null
  color?: string | null
  price?: number | string
  cost?: number | string
  mileage?: number | string
  status?: string
  location?: string | null
}

function cleanVehicle(input: VehicleInput) {
  return {
    stockNo: str(input.stockNo, 40),
    vin: nullable(input.vin, 40),
    year: int(input.year, new Date().getFullYear()),
    make: str(input.make, 60),
    model: str(input.model, 60),
    trim: nullable(input.trim, 60),
    body: nullable(input.body, 40),
    color: nullable(input.color, 40),
    price: Math.max(0, int(input.price)),
    cost: Math.max(0, int(input.cost)),
    mileage: Math.max(0, int(input.mileage)),
    status: VEHICLE_STATUSES.some((s) => s.key === input.status) ? (input.status as string) : 'available',
    location: nullable(input.location, 60),
  }
}

dealer.post('/vehicles', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const body = cleanVehicle(await c.req.json<VehicleInput>())
  if (!body.make || !body.model) return c.json({ error: 'Make and model are required.' }, 400)
  if (!body.stockNo) body.stockNo = `STK-${String(Math.floor(Math.random() * 9000) + 1000)}`
  const vehicleId = id()
  const t = now()
  await db
    .prepare(
      `INSERT INTO vehicles (id, owner_sub, stock_no, vin, year, make, model, trim, body, color, price, cost, mileage, status, location, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(vehicleId, owner, body.stockNo, body.vin, body.year, body.make, body.model, body.trim, body.body, body.color, body.price, body.cost, body.mileage, body.status, body.location, t, t)
    .run()
  const row = await db.prepare(`SELECT * FROM vehicles WHERE owner_sub = ? AND id = ?`).bind(owner, vehicleId).first()
  return privateJson(c, { vehicle: mapVehicle(row as Record<string, unknown>) }, 201)
})

dealer.patch('/vehicles/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const vehicleId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM vehicles WHERE owner_sub = ? AND id = ?`).bind(owner, vehicleId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Not found.' }, 404)
  const input = await c.req.json<VehicleInput>()
  const merged = cleanVehicle({
    stockNo: input.stockNo ?? (existing.stock_no as string),
    vin: input.vin === undefined ? (existing.vin as string | null) : input.vin,
    year: input.year ?? Number(existing.year),
    make: input.make ?? (existing.make as string),
    model: input.model ?? (existing.model as string),
    trim: input.trim === undefined ? (existing.trim as string | null) : input.trim,
    body: input.body === undefined ? (existing.body as string | null) : input.body,
    color: input.color === undefined ? (existing.color as string | null) : input.color,
    price: input.price === undefined ? Number(existing.price) : input.price,
    cost: input.cost === undefined ? Number(existing.cost) : input.cost,
    mileage: input.mileage === undefined ? Number(existing.mileage) : input.mileage,
    status: input.status ?? (existing.status as string),
    location: input.location === undefined ? (existing.location as string | null) : input.location,
  })
  await db
    .prepare(
      `UPDATE vehicles SET stock_no = ?, vin = ?, year = ?, make = ?, model = ?, trim = ?, body = ?, color = ?, price = ?, cost = ?, mileage = ?, status = ?, location = ?, updated_at = ?
       WHERE owner_sub = ? AND id = ?`,
    )
    .bind(merged.stockNo, merged.vin, merged.year, merged.make, merged.model, merged.trim, merged.body, merged.color, merged.price, merged.cost, merged.mileage, merged.status, merged.location, now(), owner, vehicleId)
    .run()
  const row = await db.prepare(`SELECT * FROM vehicles WHERE owner_sub = ? AND id = ?`).bind(owner, vehicleId).first()
  return privateJson(c, { vehicle: mapVehicle(row as Record<string, unknown>) })
})

dealer.delete('/vehicles/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await db.batch([
    db.prepare(`UPDATE deals SET vehicle_id = NULL WHERE owner_sub = ? AND vehicle_id = ?`).bind(owner, c.req.param('id')),
    db.prepare(`UPDATE appointments SET vehicle_id = NULL WHERE owner_sub = ? AND vehicle_id = ?`).bind(owner, c.req.param('id')),
    db.prepare(`DELETE FROM vehicles WHERE owner_sub = ? AND id = ?`).bind(owner, c.req.param('id')),
  ])
  return privateJson(c, { ok: true })
})

// Appointments

dealer.get('/appointments', async (c) => {
  const rows = await c
    .get('db')
    .prepare(`${APPOINTMENT_SELECT} WHERE ap.owner_sub = ? ORDER BY ap.starts_at ASC LIMIT 200`)
    .bind(c.get('user').sub)
    .all()
  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map(mapAppointment) })
})

type AppointmentInput = {
  contactId?: string | null
  vehicleId?: string | null
  kind?: string
  startsAt?: number
  durationMin?: number
  status?: string
  notes?: string | null
  /** The browser's zone, for a hand-made appointment with no booking page. */
  timezone?: string
}

const KINDS = ['test_drive', 'service', 'delivery', 'call']
const STATUSES = ['scheduled', 'confirmed', 'showed', 'no_show', 'canceled']

dealer.post('/appointments', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<AppointmentInput>()
  const startsAt = int(input.startsAt)
  if (!startsAt) return c.json({ error: 'Choose a date and time.' }, 400)
  const zone = str(input.timezone, 64)
  const appointmentId = id()
  await db
    .prepare(
      `INSERT INTO appointments (id, owner_sub, contact_id, vehicle_id, kind, starts_at, duration_min, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      appointmentId,
      owner,
      nullable(input.contactId),
      nullable(input.vehicleId),
      KINDS.includes(String(input.kind)) ? input.kind : 'test_drive',
      startsAt,
      Math.min(480, Math.max(15, int(input.durationMin, 45))),
      STATUSES.includes(String(input.status)) ? input.status : 'scheduled',
      nullable(input.notes, 400),
      now(),
    )
    .run()
  if (input.contactId) {
    await db.prepare(`UPDATE contacts SET last_activity_at = ? WHERE owner_sub = ? AND id = ?`).bind(now(), owner, input.contactId).run()
  }
  await queueReminder(db, owner, appointmentId, zone && validTimezone(zone) ? zone : undefined)
  const row = await db.prepare(`${APPOINTMENT_SELECT} WHERE ap.owner_sub = ? AND ap.id = ?`).bind(owner, appointmentId).first()
  return privateJson(c, { appointment: mapAppointment(row as Record<string, unknown>) }, 201)
})

dealer.patch('/appointments/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const appointmentId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM appointments WHERE owner_sub = ? AND id = ?`).bind(owner, appointmentId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Not found.' }, 404)
  const input = await c.req.json<AppointmentInput>()
  const zone = str(input.timezone, 64)
  await db
    .prepare(`UPDATE appointments SET contact_id = ?, vehicle_id = ?, kind = ?, starts_at = ?, duration_min = ?, status = ?, notes = ? WHERE owner_sub = ? AND id = ?`)
    .bind(
      input.contactId === undefined ? (existing.contact_id as string | null) : nullable(input.contactId),
      input.vehicleId === undefined ? (existing.vehicle_id as string | null) : nullable(input.vehicleId),
      KINDS.includes(String(input.kind)) ? input.kind : (existing.kind as string),
      input.startsAt === undefined ? Number(existing.starts_at) : int(input.startsAt),
      input.durationMin === undefined ? Number(existing.duration_min) : int(input.durationMin),
      STATUSES.includes(String(input.status)) ? input.status : (existing.status as string),
      input.notes === undefined ? (existing.notes as string | null) : nullable(input.notes, 400),
      owner,
      appointmentId,
    )
    .run()
  await queueReminder(db, owner, appointmentId, zone && validTimezone(zone) ? zone : undefined)
  const row = await db.prepare(`${APPOINTMENT_SELECT} WHERE ap.owner_sub = ? AND ap.id = ?`).bind(owner, appointmentId).first()
  return privateJson(c, { appointment: mapAppointment(row as Record<string, unknown>) })
})

dealer.delete('/appointments/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const appointmentId = c.req.param('id')
  await deleteReminders(db, owner, appointmentId)
  await db.prepare(`DELETE FROM appointments WHERE owner_sub = ? AND id = ?`).bind(owner, appointmentId).run()
  return privateJson(c, { ok: true })
})

// Automations

dealer.get('/automations', async (c) => {
  const rows = await c.get('db').prepare(`SELECT * FROM automations WHERE owner_sub = ? ORDER BY created_at ASC`).bind(c.get('user').sub).all()
  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map(mapAutomation) })
})

function cleanSteps(input: unknown): AutomationStep[] {
  if (!Array.isArray(input)) return []
  return input.slice(0, 8).flatMap((raw) => {
    const step = raw as { channel?: string; delayHours?: number; body?: string }
    const channel = step.channel === 'email' ? 'email' : step.channel === 'wait' ? 'wait' : 'sms'
    return [
      {
        channel,
        delayHours: Math.min(720, Math.max(0, int(step.delayHours))),
        body: str(step.body, 500),
      },
    ]
  })
}

dealer.post('/automations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{ name?: string; trigger?: string; steps?: unknown; active?: boolean }>()
  const name = str(input.name, 80)
  if (!name) return c.json({ error: 'Name is required.' }, 400)
  const steps = cleanSteps(input.steps)
  if (steps.length === 0) return c.json({ error: 'Add at least one step.' }, 400)
  const automationId = id()
  await db
    .prepare(`INSERT INTO automations (id, owner_sub, name, trigger, active, steps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(automationId, owner, name, str(input.trigger, 40) || 'new_lead', input.active === false ? 0 : 1, JSON.stringify(steps), now())
    .run()
  const row = await db.prepare(`SELECT * FROM automations WHERE owner_sub = ? AND id = ?`).bind(owner, automationId).first()
  return privateJson(c, { automation: mapAutomation(row as Record<string, unknown>) }, 201)
})

dealer.patch('/automations/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const automationId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM automations WHERE owner_sub = ? AND id = ?`).bind(owner, automationId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Not found.' }, 404)
  const input = await c.req.json<{ name?: string; trigger?: string; steps?: unknown; active?: boolean }>()
  const name = input.name === undefined ? (existing.name as string) : str(input.name, 80)
  if (!name) return c.json({ error: 'Name is required.' }, 400)
  const steps = input.steps === undefined ? (existing.steps as string) : JSON.stringify(cleanSteps(input.steps))
  await db
    .prepare(`UPDATE automations SET name = ?, trigger = ?, active = ?, steps = ? WHERE owner_sub = ? AND id = ?`)
    .bind(
      name,
      input.trigger === undefined ? (existing.trigger as string) : str(input.trigger, 40),
      input.active === undefined ? Number(existing.active) : input.active ? 1 : 0,
      steps,
      owner,
      automationId,
    )
    .run()
  const row = await db.prepare(`SELECT * FROM automations WHERE owner_sub = ? AND id = ?`).bind(owner, automationId).first()
  return privateJson(c, { automation: mapAutomation(row as Record<string, unknown>) })
})

dealer.delete('/automations/:id', async (c) => {
  await c.get('db').prepare(`DELETE FROM automations WHERE owner_sub = ? AND id = ?`).bind(c.get('user').sub, c.req.param('id')).run()
  return privateJson(c, { ok: true })
})

// Reputation

dealer.get('/reviews', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const [rows, summary] = await db.batch([
    db.prepare(`${REVIEW_SELECT} WHERE rv.owner_sub = ? ORDER BY rv.created_at DESC LIMIT 100`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n, COALESCE(AVG(rating), 0) AS avg FROM reviews WHERE owner_sub = ? AND rating > 0`).bind(owner),
  ])
  const items = (rows.results as Record<string, unknown>[]).map(mapReview)
  const stats = summary.results[0] as { n: number; avg: number }
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: items.filter((r) => r.rating === stars).length }))
  return privateJson(c, {
    items,
    summary: {
      average: Number(stats.avg),
      count: Number(stats.n),
      distribution,
      requested: items.filter((r) => r.status === 'requested').length,
      needsReply: items.filter((r) => r.status === 'received').length,
    },
  })
})

dealer.post('/reviews/request', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const { contactId } = await c.req.json<{ contactId?: string }>()
  if (!contactId) return c.json({ error: 'Choose a lead.' }, 400)
  const contact = await db.prepare(`SELECT id, first_name, last_name FROM contacts WHERE owner_sub = ? AND id = ?`).bind(owner, contactId).first<Record<string, unknown>>()
  if (!contact) return c.json({ error: 'Lead not found.' }, 404)
  const t = now()
  await db.batch([
    db.prepare(`INSERT INTO reviews (id, owner_sub, contact_id, rating, source, status, created_at) VALUES (?, ?, ?, 0, 'google', 'requested', ?)`).bind(id(), owner, contactId, t),
    db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, created_at) VALUES (?, ?, 'email', ?, ?, ?)`)
      .bind(id(), owner, 'Review request sent', contactId, t),
  ])
  return privateJson(c, { ok: true }, 201)
})

dealer.post('/reviews/:id/reply', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const reviewId = c.req.param('id')
  const { reply } = await c.req.json<{ reply?: string }>()
  const body = str(reply, 1000)
  if (!body) return c.json({ error: 'Write a reply.' }, 400)
  const existing = await db.prepare(`SELECT contact_id FROM reviews WHERE owner_sub = ? AND id = ?`).bind(owner, reviewId).first<{ contact_id: string | null }>()
  if (!existing) return c.json({ error: 'Not found.' }, 404)
  const t = now()
  await db.prepare(`UPDATE reviews SET reply = ?, status = 'replied', replied_at = ? WHERE owner_sub = ? AND id = ?`).bind(body, t, owner, reviewId).run()
  if (existing.contact_id) {
    await db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, created_at) VALUES (?, ?, 'note', ?, ?, ?)`)
      .bind(id(), owner, `Replied to a review: ${body}`, existing.contact_id, t)
      .run()
  }
  const row = await db.prepare(`${REVIEW_SELECT} WHERE rv.owner_sub = ? AND rv.id = ?`).bind(owner, reviewId).first()
  return privateJson(c, { review: mapReview(row as Record<string, unknown>) })
})
