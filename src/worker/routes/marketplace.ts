import { Hono } from 'hono'

import { privateJson } from '../auth'
import { hueFor, id, mapMarketplaceJob, mapVendor, mapVendorSlot, now, VENDOR_JOB_SELECT, VENDOR_SELECT, VENDOR_SLOT_SELECT } from '../db'
import type { AppContext } from '../env'
import { JOB_STATUSES, VENDOR_CATEGORIES, type JobStatus, type VendorCategory } from '../../shared/types'

// Marketplace: independent vendors post the times they are free. Dealers book
// them for lot work, then rate the result (the satisfaction score).

export const marketplace = new Hono<AppContext>()

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const nullable = (value: unknown, max = 200) => {
  const clean = str(value, max)
  return clean || null
}
const int = (value: unknown, fallback = 0) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? n : fallback
}
const isCategory = (value: unknown): value is VendorCategory => VENDOR_CATEGORIES.some((c) => c.key === value)
const isStatus = (value: unknown): value is JobStatus => JOB_STATUSES.some((s) => s.key === value)

function cleanSkills(input: unknown): string[] {
  const source = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : []
  return source
    .map((skill) => str(skill, 40))
    .filter(Boolean)
    .slice(0, 8)
}

// Vendors

marketplace.get('/vendors', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const category = c.req.query('category')
  const where = ['v.owner_sub = ?']
  const binds: unknown[] = [owner]
  if (q) {
    where.push(`(v.name LIKE ? OR v.business LIKE ? OR v.headline LIKE ? OR v.skills LIKE ?)`)
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like, like)
  }
  if (category && isCategory(category)) {
    where.push('v.category = ?')
    binds.push(category)
  }
  if (c.req.query('available') === '1') where.push('v.available = 1')
  const rows = await db
    .prepare(`${VENDOR_SELECT} WHERE ${where.join(' AND ')} ORDER BY v.available DESC, rating DESC, v.name ASC LIMIT 100`)
    .bind(...binds)
    .all()
  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map(mapVendor) })
})

marketplace.get('/vendors/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const vendorId = c.req.param('id')
  const [vendor, slots, jobs] = await db.batch([
    db.prepare(`${VENDOR_SELECT} WHERE v.owner_sub = ? AND v.id = ?`).bind(owner, vendorId),
    db
      .prepare(`${VENDOR_SLOT_SELECT} WHERE s.owner_sub = ? AND s.vendor_id = ? AND s.starts_at > ? ORDER BY s.starts_at ASC LIMIT 40`)
      .bind(owner, vendorId, now()),
    db.prepare(`${VENDOR_JOB_SELECT} WHERE j.owner_sub = ? AND j.vendor_id = ? ORDER BY j.starts_at DESC LIMIT 20`).bind(owner, vendorId),
  ])
  const row = vendor.results[0]
  if (!row) return c.json({ error: 'Vendor not found.' }, 404)
  return privateJson(c, {
    vendor: mapVendor(row as Record<string, unknown>),
    slots: (slots.results as Record<string, unknown>[]).map(mapVendorSlot),
    jobs: (jobs.results as Record<string, unknown>[]).map(mapMarketplaceJob),
  })
})

type VendorInput = {
  name?: string
  business?: string
  category?: string
  headline?: string
  bio?: string | null
  phone?: string | null
  email?: string | null
  area?: string | null
  travelRadius?: number | string
  hourlyRate?: number | string
  minHours?: number | string
  available?: boolean
  skills?: unknown
}

marketplace.post('/vendors', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<VendorInput>()
  const name = str(input.name, 80)
  if (!name) return c.json({ error: 'Add the vendor name.' }, 400)
  if (!isCategory(input.category)) return c.json({ error: 'Choose a service category.' }, 400)
  const vendorId = id()
  const t = now()
  const business = str(input.business, 80) || name
  await db
    .prepare(
      `INSERT INTO vendors (id, owner_sub, name, business, category, headline, bio, phone, email, area, travel_radius, hourly_rate, min_hours, available, skills, hue, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      vendorId,
      owner,
      name,
      business,
      input.category,
      str(input.headline, 120) || `${business} takes lot work.`,
      nullable(input.bio, 600),
      nullable(input.phone, 40),
      nullable(input.email, 120),
      nullable(input.area, 80),
      Math.min(200, Math.max(0, int(input.travelRadius, 20))),
      Math.min(1000, Math.max(0, int(input.hourlyRate, 75))),
      Math.min(8, Math.max(1, int(input.minHours, 1))),
      input.available === false ? 0 : 1,
      JSON.stringify(cleanSkills(input.skills)),
      hueFor(name),
      t,
      t,
    )
    .run()
  const row = await db.prepare(`${VENDOR_SELECT} WHERE v.owner_sub = ? AND v.id = ?`).bind(owner, vendorId).first()
  return privateJson(c, { vendor: mapVendor(row as Record<string, unknown>) }, 201)
})

marketplace.patch('/vendors/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const vendorId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM vendors WHERE owner_sub = ? AND id = ?`).bind(owner, vendorId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Vendor not found.' }, 404)
  const input = await c.req.json<VendorInput>()
  const name = input.name === undefined ? (existing.name as string) : str(input.name, 80)
  if (!name) return c.json({ error: 'Add the vendor name.' }, 400)
  const category = input.category === undefined ? (existing.category as string) : input.category
  if (!isCategory(category)) return c.json({ error: 'Choose a service category.' }, 400)
  await db
    .prepare(
      `UPDATE vendors SET name = ?, business = ?, category = ?, headline = ?, bio = ?, phone = ?, email = ?, area = ?, travel_radius = ?, hourly_rate = ?, min_hours = ?, available = ?, skills = ?, updated_at = ?
       WHERE owner_sub = ? AND id = ?`,
    )
    .bind(
      name,
      input.business === undefined ? (existing.business as string) : str(input.business, 80) || name,
      category,
      input.headline === undefined ? (existing.headline as string) : str(input.headline, 120),
      input.bio === undefined ? (existing.bio as string | null) : nullable(input.bio, 600),
      input.phone === undefined ? (existing.phone as string | null) : nullable(input.phone, 40),
      input.email === undefined ? (existing.email as string | null) : nullable(input.email, 120),
      input.area === undefined ? (existing.area as string | null) : nullable(input.area, 80),
      input.travelRadius === undefined ? Number(existing.travel_radius) : Math.min(200, Math.max(0, int(input.travelRadius, 20))),
      input.hourlyRate === undefined ? Number(existing.hourly_rate) : Math.min(1000, Math.max(0, int(input.hourlyRate, 75))),
      input.minHours === undefined ? Number(existing.min_hours) : Math.min(8, Math.max(1, int(input.minHours, 1))),
      input.available === undefined ? Number(existing.available) : input.available ? 1 : 0,
      input.skills === undefined ? (existing.skills as string) : JSON.stringify(cleanSkills(input.skills)),
      now(),
      owner,
      vendorId,
    )
    .run()
  const row = await db.prepare(`${VENDOR_SELECT} WHERE v.owner_sub = ? AND v.id = ?`).bind(owner, vendorId).first()
  return privateJson(c, { vendor: mapVendor(row as Record<string, unknown>) })
})

marketplace.delete('/vendors/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const vendorId = c.req.param('id')
  await db.batch([
    db.prepare(`DELETE FROM vendor_slots WHERE owner_sub = ? AND vendor_id = ?`).bind(owner, vendorId),
    db.prepare(`DELETE FROM vendor_jobs WHERE owner_sub = ? AND vendor_id = ?`).bind(owner, vendorId),
    db.prepare(`DELETE FROM vendors WHERE owner_sub = ? AND id = ?`).bind(owner, vendorId),
  ])
  return privateJson(c, { ok: true })
})

// Availability

marketplace.post('/vendors/:id/slots', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const vendorId = c.req.param('id')
  const vendor = await db.prepare(`SELECT id FROM vendors WHERE owner_sub = ? AND id = ?`).bind(owner, vendorId).first()
  if (!vendor) return c.json({ error: 'Vendor not found.' }, 404)
  const input = await c.req.json<{ startsAt?: number; durationMin?: number; note?: string | null }>()
  const startsAt = int(input.startsAt)
  if (!startsAt) return c.json({ error: 'Choose a date and time.' }, 400)
  const slotId = id()
  await db
    .prepare(`INSERT INTO vendor_slots (id, owner_sub, vendor_id, starts_at, duration_min, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(slotId, owner, vendorId, startsAt, Math.min(480, Math.max(30, int(input.durationMin, 120))), nullable(input.note, 120), now())
    .run()
  const row = await db.prepare(`${VENDOR_SLOT_SELECT} WHERE s.owner_sub = ? AND s.id = ?`).bind(owner, slotId).first()
  return privateJson(c, { slot: mapVendorSlot(row as Record<string, unknown>) }, 201)
})

marketplace.delete('/slots/:id', async (c) => {
  await c.get('db').prepare(`DELETE FROM vendor_slots WHERE owner_sub = ? AND id = ?`).bind(c.get('user').sub, c.req.param('id')).run()
  return privateJson(c, { ok: true })
})

// Jobs

marketplace.get('/jobs', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const status = c.req.query('status')
  const vendorId = c.req.query('vendorId')
  const where = ['j.owner_sub = ?']
  const binds: unknown[] = [owner]
  if (status && isStatus(status)) {
    where.push('j.status = ?')
    binds.push(status)
  }
  if (vendorId) {
    where.push('j.vendor_id = ?')
    binds.push(vendorId)
  }
  const rows = await db
    .prepare(`${VENDOR_JOB_SELECT} WHERE ${where.join(' AND ')} ORDER BY CASE j.status WHEN 'in_progress' THEN 0 WHEN 'accepted' THEN 1 WHEN 'requested' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END, j.starts_at DESC LIMIT 200`)
    .bind(...binds)
    .all()
  const items = (rows.results as Record<string, unknown>[]).map(mapMarketplaceJob)
  const rated = items.filter((job) => job.rating !== null)
  return privateJson(c, {
    items,
    summary: {
      open: items.filter((job) => job.status === 'requested' || job.status === 'accepted').length,
      inProgress: items.filter((job) => job.status === 'in_progress').length,
      completed: items.filter((job) => job.status === 'completed').length,
      rating: rated.length ? rated.reduce((sum, job) => sum + (job.rating ?? 0), 0) / rated.length : null,
      spend: items.filter((job) => job.status === 'completed').reduce((sum, job) => sum + job.total, 0),
    },
  })
})

type JobInput = {
  vendorId?: string
  service?: string
  vehicleId?: string | null
  startsAt?: number
  durationMin?: number
  notes?: string | null
  status?: string
}

marketplace.post('/jobs', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<JobInput>()
  if (!input.vendorId) return c.json({ error: 'Choose a vendor.' }, 400)
  const service = str(input.service, 120)
  if (!service) return c.json({ error: 'Say what the job is.' }, 400)
  const startsAt = int(input.startsAt)
  if (!startsAt) return c.json({ error: 'Choose a date and time.' }, 400)
  const vendor = await db
    .prepare(`SELECT id, hourly_rate, min_hours FROM vendors WHERE owner_sub = ? AND id = ?`)
    .bind(owner, input.vendorId)
    .first<{ id: string; hourly_rate: number; min_hours: number }>()
  if (!vendor) return c.json({ error: 'Vendor not found.' }, 404)
  const clash = await db
    .prepare(`SELECT id FROM vendor_jobs WHERE owner_sub = ? AND vendor_id = ? AND starts_at = ? AND status != 'canceled'`)
    .bind(owner, input.vendorId, startsAt)
    .first()
  if (clash) return c.json({ error: 'That vendor is already booked at this time.' }, 409)
  const durationMin = Math.min(480, Math.max(30, int(input.durationMin, 120)))
  const rate = Number(vendor.hourly_rate)
  const hours = Math.max(Number(vendor.min_hours), durationMin / 60)
  const jobId = id()
  const t = now()
  await db
    .prepare(
      `INSERT INTO vendor_jobs (id, owner_sub, vendor_id, vehicle_id, service, starts_at, duration_min, rate, total, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?)`,
    )
    .bind(jobId, owner, input.vendorId, nullable(input.vehicleId), service, startsAt, durationMin, rate, Math.round(rate * hours), nullable(input.notes, 400), t, t)
    .run()
  const row = await db.prepare(`${VENDOR_JOB_SELECT} WHERE j.owner_sub = ? AND j.id = ?`).bind(owner, jobId).first()
  return privateJson(c, { job: mapMarketplaceJob(row as Record<string, unknown>) }, 201)
})

// Who may move a job to which stage.
const NEXT_STATUS: Record<JobStatus, JobStatus[]> = {
  requested: ['accepted', 'canceled'],
  accepted: ['in_progress', 'canceled'],
  in_progress: ['completed', 'canceled'],
  completed: [],
  canceled: [],
}

marketplace.patch('/jobs/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const jobId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM vendor_jobs WHERE owner_sub = ? AND id = ?`).bind(owner, jobId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Job not found.' }, 404)
  const input = await c.req.json<JobInput>()
  const current = existing.status as JobStatus
  let status = current
  if (input.status !== undefined && input.status !== current) {
    if (!isStatus(input.status)) return c.json({ error: 'Unknown status.' }, 400)
    if (!NEXT_STATUS[current].includes(input.status)) return c.json({ error: `A job that is ${current} cannot move to ${input.status}.` }, 400)
    status = input.status
  }
  const completedAt = status === 'completed' ? (existing.completed_at as number | null) ?? now() : (existing.completed_at as number | null)
  await db
    .prepare(`UPDATE vendor_jobs SET status = ?, starts_at = ?, duration_min = ?, notes = ?, service = ?, completed_at = ?, updated_at = ? WHERE owner_sub = ? AND id = ?`)
    .bind(
      status,
      input.startsAt === undefined ? Number(existing.starts_at) : int(input.startsAt),
      input.durationMin === undefined ? Number(existing.duration_min) : Math.min(480, Math.max(30, int(input.durationMin, 120))),
      input.notes === undefined ? (existing.notes as string | null) : nullable(input.notes, 400),
      input.service === undefined ? (existing.service as string) : str(input.service, 120) || (existing.service as string),
      completedAt,
      now(),
      owner,
      jobId,
    )
    .run()
  const row = await db.prepare(`${VENDOR_JOB_SELECT} WHERE j.owner_sub = ? AND j.id = ?`).bind(owner, jobId).first()
  return privateJson(c, { job: mapMarketplaceJob(row as Record<string, unknown>) })
})

marketplace.post('/jobs/:id/rate', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const jobId = c.req.param('id')
  const { rating, feedback } = await c.req.json<{ rating?: number; feedback?: string }>()
  const score = int(rating)
  if (score < 1 || score > 5) return c.json({ error: 'Choose 1 to 5 stars.' }, 400)
  const existing = await db.prepare(`SELECT status, vendor_id FROM vendor_jobs WHERE owner_sub = ? AND id = ?`).bind(owner, jobId).first<{ status: string; vendor_id: string }>()
  if (!existing) return c.json({ error: 'Job not found.' }, 404)
  if (existing.status !== 'completed') return c.json({ error: 'Rate the job after it is complete.' }, 400)
  await db.prepare(`UPDATE vendor_jobs SET rating = ?, feedback = ?, updated_at = ? WHERE owner_sub = ? AND id = ?`).bind(score, nullable(feedback, 600), now(), owner, jobId).run()
  const row = await db.prepare(`${VENDOR_JOB_SELECT} WHERE j.owner_sub = ? AND j.id = ?`).bind(owner, jobId).first()
  return privateJson(c, { job: mapMarketplaceJob(row as Record<string, unknown>) })
})
