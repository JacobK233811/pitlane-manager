import { Hono } from 'hono'

import { BOOKING_DEFAULTS, REMINDER_OPTIONS } from '../../shared/booking'
import { authMode, privateJson } from '../auth'
import {
  ACTIVITY_SELECT,
  APPOINTMENT_SELECT,
  CONVERSATION_SELECT,
  TASK_SELECT,
  mapActivity,
  mapAppointment,
  mapConversation,
  mapTask,
  now,
} from '../db'
import type { AppContext } from '../env'
import { cancelOwnerReminders, releaseDueReminders, rescheduleReminders } from '../reminders'
import { clearWorkspace, seedWorkspace } from '../seed'
import type { DealStage, Me, Overview } from '../../shared/types'

export const workspace = new Hono<AppContext>()

export async function ensureWorkspace(db: D1Database, owner: string, name: string) {
  const row = await db
    .prepare(`SELECT name, seeded_at, reminder_hours FROM workspaces WHERE owner_sub = ?`)
    .bind(owner)
    .first<{ name: string; seeded_at: number | null; reminder_hours: number }>()
  if (row && row.seeded_at !== null) return row
  if (!row) {
    await db.prepare(`INSERT INTO workspaces (owner_sub, name, created_at) VALUES (?, ?, ?)`).bind(owner, name, now()).run()
  }
  // A null seeded_at means the demo workspace or a seed that failed part-way.
  // A cleared workspace has a timestamp, so the next open leaves it empty.
  await seedWorkspace(db, owner)
  return {
    name: row?.name ?? name,
    seeded_at: now(),
    reminder_hours: Number(row?.reminder_hours ?? BOOKING_DEFAULTS.reminderHours),
  }
}

workspace.get('/me', async (c) => {
  const user = c.get('user')
  const db = c.get('db')
  const ws = await ensureWorkspace(db, user.sub, `${user.name?.split(' ')[0] ?? 'Your'}'s dealership`)
  const body: Me = {
    user: { sub: user.sub, name: user.name, email: user.email, picture: user.picture, role: user.role },
    workspace: { name: ws.name, seededAt: ws.seeded_at, reminderHours: Number(ws.reminder_hours ?? BOOKING_DEFAULTS.reminderHours) },
    capabilities: {
      database: true,
      files: Boolean(c.env.FILES),
      auth: authMode(c.env),
    },
  }
  return privateJson(c, body)
})

workspace.patch('/workspace', async (c) => {
  const body: { name?: unknown; reminderHours?: unknown } = await c.req
    .json<{ name?: unknown; reminderHours?: unknown }>()
    .catch(() => ({}))
  const db = c.get('db')
  const owner = c.get('user').sub
  const wantsName = body.name !== undefined
  const wantsReminder = body.reminderHours !== undefined
  if (!wantsName && !wantsReminder) return c.json({ error: 'Nothing to save.' }, 400)

  const clean = wantsName ? String(body.name).trim().slice(0, 60) : ''
  if (wantsName && !clean) return c.json({ error: 'Name is required.' }, 400)

  const hours =
    typeof body.reminderHours === 'number' && Number.isInteger(body.reminderHours) ? body.reminderHours : Number.NaN
  if (wantsReminder && !REMINDER_OPTIONS.includes(hours as (typeof REMINDER_OPTIONS)[number])) {
    return c.json({ error: 'Pick a reminder lead time.' }, 400)
  }

  const current = await db
    .prepare(`SELECT reminder_hours FROM workspaces WHERE owner_sub = ?`)
    .bind(owner)
    .first<{ reminder_hours: number }>()

  if (wantsName) {
    await db.prepare(`UPDATE workspaces SET name = ? WHERE owner_sub = ?`).bind(clean, owner).run()
  }
  if (wantsReminder) {
    await db.prepare(`UPDATE workspaces SET reminder_hours = ? WHERE owner_sub = ?`).bind(hours, owner).run()
    if (Number(current?.reminder_hours ?? BOOKING_DEFAULTS.reminderHours) !== hours) {
      if (hours === 0) await cancelOwnerReminders(db, owner)
      else await rescheduleReminders(db, owner)
    }
  }

  return privateJson(c, {
    ok: true,
    ...(wantsName ? { name: clean } : {}),
    ...(wantsReminder ? { reminderHours: hours } : {}),
  })
})

workspace.post('/workspace/reset', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await clearWorkspace(db, owner, c.env.FILES)
  await seedWorkspace(db, owner)
  return privateJson(c, { ok: true })
})

workspace.delete('/workspace/data', async (c) => {
  await clearWorkspace(c.get('db'), c.get('user').sub, c.env.FILES)
  return privateJson(c, { ok: true })
})

workspace.get('/overview', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await releaseDueReminders(db, owner)
  const t = now()
  const startOfDay = new Date(t)
  startOfDay.setHours(0, 0, 0, 0)
  const startOfMonth = new Date(t)
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)
  const startOfLast = new Date(startOfMonth)
  startOfLast.setMonth(startOfLast.getMonth() - 1)
  const sixMonths = new Date(startOfMonth)
  sixMonths.setMonth(sixMonths.getMonth() - 5)
  const month = startOfMonth.toISOString().slice(0, 10)
  const lastMonth = startOfLast.toISOString().slice(0, 10)

  const [
    leadsToday,
    leadsYesterday,
    appointmentsToday,
    soldThis,
    soldLast,
    soldUnits,
    pipeline,
    openDeals,
    unread,
    reviews,
    tasksDue,
    stages,
    sold,
    activity,
    tasks,
    todayAppointments,
    conversations,
    messages,
  ] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM contacts WHERE owner_sub = ? AND created_at >= ?`).bind(owner, startOfDay.getTime()),
    db.prepare(`SELECT COUNT(*) AS n FROM contacts WHERE owner_sub = ? AND created_at >= ? AND created_at < ?`).bind(owner, startOfDay.getTime() - 86_400_000, startOfDay.getTime()),
    db.prepare(`SELECT COUNT(*) AS n FROM appointments WHERE owner_sub = ? AND status != 'canceled' AND starts_at >= ? AND starts_at < ?`).bind(owner, startOfDay.getTime(), startOfDay.getTime() + 86_400_000),
    db.prepare(`SELECT COALESCE(SUM(value),0) AS v FROM deals WHERE owner_sub = ? AND stage = 'sold' AND close_date >= ?`).bind(owner, month),
    db.prepare(`SELECT COALESCE(SUM(value),0) AS v FROM deals WHERE owner_sub = ? AND stage = 'sold' AND close_date >= ? AND close_date < ?`).bind(owner, lastMonth, month),
    db.prepare(`SELECT COUNT(*) AS n FROM deals WHERE owner_sub = ? AND stage = 'sold' AND close_date >= ?`).bind(owner, month),
    db.prepare(`SELECT COALESCE(SUM(value),0) AS v FROM deals WHERE owner_sub = ? AND stage NOT IN ('sold','lost')`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n FROM deals WHERE owner_sub = ? AND stage NOT IN ('sold','lost')`).bind(owner),
    db.prepare(`SELECT COALESCE(SUM(unread),0) AS n FROM conversations WHERE owner_sub = ?`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n, COALESCE(AVG(rating),0) AS avg FROM reviews WHERE owner_sub = ? AND rating > 0`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE owner_sub = ? AND done_at IS NULL AND due_at IS NOT NULL AND due_at <= ?`).bind(owner, t + 86_400_000),
    db.prepare(`SELECT stage, COUNT(*) AS n, COALESCE(SUM(value),0) AS v FROM deals WHERE owner_sub = ? GROUP BY stage`).bind(owner),
    db
      .prepare(
        `SELECT substr(close_date, 1, 7) AS ym, COALESCE(SUM(value),0) AS v FROM deals
         WHERE owner_sub = ? AND stage = 'sold' AND close_date >= ? GROUP BY ym ORDER BY ym`,
      )
      .bind(owner, sixMonths.toISOString().slice(0, 10)),
    db.prepare(`${ACTIVITY_SELECT} WHERE a.owner_sub = ? ORDER BY a.created_at DESC LIMIT 8`).bind(owner),
    db.prepare(`${TASK_SELECT} WHERE t.owner_sub = ? AND t.done_at IS NULL ORDER BY t.due_at IS NULL, t.due_at ASC LIMIT 6`).bind(owner),
    db
      .prepare(`${APPOINTMENT_SELECT} WHERE ap.owner_sub = ? AND ap.status != 'canceled' AND ap.starts_at >= ? AND ap.starts_at < ? ORDER BY ap.starts_at ASC LIMIT 8`)
      .bind(owner, startOfDay.getTime(), startOfDay.getTime() + 86_400_000),
    db.prepare(`${CONVERSATION_SELECT} WHERE cv.owner_sub = ? ORDER BY cv.last_message_at DESC LIMIT 5`).bind(owner),
    db.prepare(`SELECT conversation_id, direction, created_at FROM messages WHERE owner_sub = ? ORDER BY conversation_id, created_at LIMIT 400`).bind(owner),
  ])

  const months: { label: string; value: number }[] = []
  const byMonth = new Map((sold.results as { ym: string; v: number }[]).map((r) => [r.ym, Number(r.v)]))
  for (let i = 0; i < 6; i++) {
    const d = new Date(sixMonths)
    d.setMonth(d.getMonth() + i)
    months.push({ label: d.toLocaleString('en', { month: 'short' }), value: byMonth.get(d.toISOString().slice(0, 7)) ?? 0 })
  }

  // Speed to lead: the average gap from a customer message to our next reply.
  const gaps: number[] = []
  let waiting: number | null = null
  for (const row of messages.results as { conversation_id: string; direction: string; created_at: number }[]) {
    if (row.direction === 'in') waiting = Number(row.created_at)
    else if (waiting !== null) {
      gaps.push(Math.max(0, (Number(row.created_at) - waiting) / 60_000))
      waiting = null
    }
  }
  const avgResponseMin = gaps.length ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length) : null

  const stageRows = stages.results as { stage: DealStage; n: number; v: number }[]
  const reviewStats = reviews.results[0] as { n: number; avg: number }
  const body: Overview = {
    kpis: {
      leadsToday: Number((leadsToday.results[0] as { n: number }).n),
      leadsYesterday: Number((leadsYesterday.results[0] as { n: number }).n),
      appointmentsToday: Number((appointmentsToday.results[0] as { n: number }).n),
      soldThisMonth: Number((soldThis.results[0] as { v: number }).v),
      soldLastMonth: Number((soldLast.results[0] as { v: number }).v),
      soldUnits: Number((soldUnits.results[0] as { n: number }).n),
      pipelineValue: Number((pipeline.results[0] as { v: number }).v),
      openDeals: Number((openDeals.results[0] as { n: number }).n),
      unreadMessages: Number((unread.results[0] as { n: number }).n),
      reviewRating: Number(reviewStats.n) ? Number(reviewStats.avg) : null,
      reviewCount: Number(reviewStats.n),
      tasksDue: Number((tasksDue.results[0] as { n: number }).n),
      avgResponseMin,
    },
    soldSeries: months,
    stageTotals: (['new', 'contacted', 'appointment', 'showed', 'negotiation', 'sold', 'lost'] as DealStage[]).map((stage) => {
      const row = stageRows.find((r) => r.stage === stage)
      return { stage, count: Number(row?.n ?? 0), value: Number(row?.v ?? 0) }
    }),
    recentActivity: (activity.results as Record<string, unknown>[]).map(mapActivity),
    upcomingTasks: (tasks.results as Record<string, unknown>[]).map(mapTask),
    todayAppointments: (todayAppointments.results as Record<string, unknown>[]).map(mapAppointment),
    recentConversations: (conversations.results as Record<string, unknown>[]).map(mapConversation),
  }
  return privateJson(c, body)
})

workspace.get('/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim()
  if (q.length < 1) return privateJson(c, { contacts: [], companies: [], deals: [], vehicles: [], vendors: [] })
  const db = c.get('db')
  const owner = c.get('user').sub
  const like = `%${q.replace(/[%_]/g, '')}%`
  const [contacts, companies, deals, vehicles, vendors] = await db.batch([
    db
      .prepare(
        `SELECT id, first_name, last_name, email, phone, hue FROM contacts WHERE owner_sub = ? AND (first_name || ' ' || last_name LIKE ? OR email LIKE ? OR phone LIKE ?) ORDER BY last_activity_at DESC LIMIT 5`,
      )
      .bind(owner, like, like, like),
    db.prepare(`SELECT id, name, domain, hue FROM companies WHERE owner_sub = ? AND name LIKE ? ORDER BY name LIMIT 5`).bind(owner, like),
    db.prepare(`SELECT id, title, stage, value FROM deals WHERE owner_sub = ? AND title LIKE ? ORDER BY updated_at DESC LIMIT 5`).bind(owner, like),
    db.prepare(`SELECT id, year, make, model, stock_no FROM vehicles WHERE owner_sub = ? AND (make || ' ' || model LIKE ? OR stock_no LIKE ?) ORDER BY created_at DESC LIMIT 5`).bind(owner, like, like),
    db.prepare(`SELECT id, name, business, category, hue FROM vendors WHERE owner_sub = ? AND (name LIKE ? OR business LIKE ? OR skills LIKE ?) ORDER BY name LIMIT 5`).bind(owner, like, like, like),
  ])
  return privateJson(c, {
    contacts: (contacts.results as Record<string, unknown>[]).map((r) => ({
      id: r.id,
      name: `${r.first_name} ${r.last_name}`.trim(),
      email: r.email,
      phone: r.phone,
      hue: r.hue,
    })),
    companies: companies.results,
    deals: deals.results,
    vehicles: (vehicles.results as Record<string, unknown>[]).map((r) => ({
      id: r.id,
      label: `${r.year} ${r.make} ${r.model}`,
      stockNo: r.stock_no,
    })),
    vendors: vendors.results,
  })
})
