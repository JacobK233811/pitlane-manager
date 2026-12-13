import type { MiddlewareHandler } from 'hono'

import { monthlyPayment } from '../shared/loan'
import type { BookingPage } from '../shared/types'
import type { AppContext } from './env'

// Schema lives with the Worker: D1 has no migration tool on Freebuff Sites, so
// tables are created on the first request of each isolate (cheap: one batch of
// IF NOT EXISTS statements). Add new statements at the end for new columns or
// tables; never edit existing ones in place once deployed.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS workspaces (
    owner_sub TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    seeded_at INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    domain TEXT,
    industry TEXT,
    size TEXT,
    location TEXT,
    hue INTEGER NOT NULL DEFAULT 220,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS companies_owner ON companies(owner_sub, name)`,
  `CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    company_id TEXT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL DEFAULT '',
    email TEXT,
    phone TEXT,
    title TEXT,
    status TEXT NOT NULL DEFAULT 'lead',
    avatar_key TEXT,
    hue INTEGER NOT NULL DEFAULT 220,
    last_activity_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS contacts_owner ON contacts(owner_sub, last_activity_at DESC)`,
  `CREATE INDEX IF NOT EXISTS contacts_company ON contacts(owner_sub, company_id)`,
  `CREATE TABLE IF NOT EXISTS deals (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    title TEXT NOT NULL,
    company_id TEXT,
    contact_id TEXT,
    value INTEGER NOT NULL DEFAULT 0,
    stage TEXT NOT NULL DEFAULT 'lead',
    position REAL NOT NULL DEFAULT 0,
    close_date TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS deals_owner ON deals(owner_sub, stage, position)`,
  `CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    kind TEXT NOT NULL,
    body TEXT NOT NULL,
    contact_id TEXT,
    deal_id TEXT,
    company_id TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS activities_owner ON activities(owner_sub, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS activities_contact ON activities(owner_sub, contact_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS activities_deal ON activities(owner_sub, deal_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    title TEXT NOT NULL,
    due_at INTEGER,
    done_at INTEGER,
    contact_id TEXT,
    deal_id TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS tasks_owner ON tasks(owner_sub, done_at, due_at)`,
  `CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    key TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    mime TEXT NOT NULL,
    contact_id TEXT,
    deal_id TEXT,
    company_id TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS files_owner ON files(owner_sub, created_at DESC)`,
  // Inventory
  `CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    stock_no TEXT NOT NULL,
    vin TEXT,
    year INTEGER NOT NULL,
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    trim TEXT,
    body TEXT,
    color TEXT,
    price INTEGER NOT NULL DEFAULT 0,
    cost INTEGER NOT NULL DEFAULT 0,
    mileage INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'available',
    location TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS vehicles_owner ON vehicles(owner_sub, status, created_at DESC)`,
  // Conversations
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'sms',
    subject TEXT,
    unread INTEGER NOT NULL DEFAULT 0,
    last_message TEXT NOT NULL DEFAULT '',
    last_message_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS conversations_owner ON conversations(owner_sub, last_message_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    conversation_id TEXT NOT NULL,
    direction TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS messages_conversation ON messages(owner_sub, conversation_id, created_at)`,
  // Appointments
  `CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    contact_id TEXT,
    vehicle_id TEXT,
    kind TEXT NOT NULL DEFAULT 'test_drive',
    starts_at INTEGER NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 45,
    status TEXT NOT NULL DEFAULT 'scheduled',
    notes TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS appointments_owner ON appointments(owner_sub, starts_at)`,
  // Follow-up automations
  `CREATE TABLE IF NOT EXISTS automations (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    trigger TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    runs INTEGER NOT NULL DEFAULT 0,
    replies INTEGER NOT NULL DEFAULT 0,
    steps TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS automations_owner ON automations(owner_sub, created_at DESC)`,
  // Reputation
  `CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    contact_id TEXT,
    rating INTEGER NOT NULL DEFAULT 0,
    body TEXT,
    reply TEXT,
    source TEXT NOT NULL DEFAULT 'google',
    status TEXT NOT NULL DEFAULT 'requested',
    created_at INTEGER NOT NULL,
    replied_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS reviews_owner ON reviews(owner_sub, created_at DESC)`,
  // Auction purchases and the loans that financed them.
  `CREATE TABLE IF NOT EXISTS auction_purchases (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    vehicle_id TEXT,
    title TEXT NOT NULL,
    auction TEXT,
    lot_no TEXT,
    purchase_date TEXT NOT NULL,
    price INTEGER NOT NULL DEFAULT 0,
    fees INTEGER NOT NULL DEFAULT 0,
    down_payment INTEGER NOT NULL DEFAULT 0,
    financed INTEGER NOT NULL DEFAULT 0,
    lender TEXT,
    annual_rate REAL NOT NULL DEFAULT 0,
    term_months INTEGER NOT NULL DEFAULT 0,
    start_date TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS auction_purchases_owner ON auction_purchases(owner_sub, purchase_date DESC)`,
  // Marketplace: independent vendors, the times they post, and dealer jobs.
  `CREATE TABLE IF NOT EXISTS vendors (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    business TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'tires',
    headline TEXT NOT NULL DEFAULT '',
    bio TEXT,
    phone TEXT,
    email TEXT,
    area TEXT,
    travel_radius INTEGER NOT NULL DEFAULT 20,
    hourly_rate INTEGER NOT NULL DEFAULT 0,
    min_hours INTEGER NOT NULL DEFAULT 1,
    available INTEGER NOT NULL DEFAULT 1,
    skills TEXT NOT NULL DEFAULT '[]',
    hue INTEGER NOT NULL DEFAULT 220,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS vendors_owner ON vendors(owner_sub, category, name)`,
  `CREATE TABLE IF NOT EXISTS vendor_slots (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    vendor_id TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 120,
    note TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS vendor_slots_owner ON vendor_slots(owner_sub, vendor_id, starts_at)`,
  `CREATE TABLE IF NOT EXISTS vendor_jobs (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    vendor_id TEXT NOT NULL,
    vehicle_id TEXT,
    service TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 120,
    rate INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'requested',
    notes TEXT,
    rating INTEGER,
    feedback TEXT,
    completed_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS vendor_jobs_owner ON vendor_jobs(owner_sub, status, starts_at)`,
  // Accounts. A user owns exactly one workspace, keyed by the user id. The
  // password hash is self-describing (see src/shared/password.ts).
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'owner',
    workspace_name TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    disabled_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS users_email ON users(email)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`,
  // AI receptionist: one agent per workspace, the facts it answers from, and
  // the website conversations it holds.
  `CREATE TABLE IF NOT EXISTS ai_agents (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    widget_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT 'Receptionist',
    business_name TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'autopilot',
    active INTEGER NOT NULL DEFAULT 0,
    greeting TEXT NOT NULL DEFAULT '',
    personality TEXT NOT NULL DEFAULT '',
    goal TEXT NOT NULL DEFAULT '',
    extra_info TEXT NOT NULL DEFAULT '',
    hours TEXT NOT NULL DEFAULT '',
    response_delay_sec INTEGER NOT NULL DEFAULT 8,
    max_messages INTEGER NOT NULL DEFAULT 15,
    stop_phrases TEXT NOT NULL DEFAULT '[]',
    handover_phrases TEXT NOT NULL DEFAULT '[]',
    follow_up_enabled INTEGER NOT NULL DEFAULT 1,
    follow_ups TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS ai_agents_owner ON ai_agents(owner_sub)`,
  `CREATE TABLE IF NOT EXISTS ai_knowledge (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'text',
    title TEXT NOT NULL,
    question TEXT,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS ai_knowledge_owner ON ai_knowledge(owner_sub, created_at)`,
  `CREATE TABLE IF NOT EXISTS ai_sessions (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    visitor_name TEXT,
    visitor_phone TEXT,
    visitor_email TEXT,
    contact_id TEXT,
    deal_id TEXT,
    page_url TEXT,
    status TEXT NOT NULL DEFAULT 'bot',
    turns INTEGER NOT NULL DEFAULT 0,
    follow_ups_sent INTEGER NOT NULL DEFAULT 0,
    last_message TEXT NOT NULL DEFAULT '',
    last_message_at INTEGER NOT NULL,
    last_visitor_at INTEGER,
    last_bot_at INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS ai_sessions_owner ON ai_sessions(owner_sub, last_message_at DESC)`,
  `CREATE TABLE IF NOT EXISTS ai_messages (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS ai_messages_session ON ai_messages(owner_sub, session_id, created_at)`,
  // Public booking page: one link per workspace, the lot's open hours, and the
  // slots the page offers. Appointments stay the single source of booked time.
  `CREATE TABLE IF NOT EXISTS booking_settings (
    owner_sub TEXT PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    active INTEGER NOT NULL DEFAULT 1,
    timezone TEXT NOT NULL DEFAULT 'America/New_York',
    weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]',
    start_min INTEGER NOT NULL DEFAULT 540,
    end_min INTEGER NOT NULL DEFAULT 1080,
    slot_min INTEGER NOT NULL DEFAULT 45,
    lead_min INTEGER NOT NULL DEFAULT 120,
    days_ahead INTEGER NOT NULL DEFAULT 14,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Queued appointment reminders. One row waits until its due time, then the
  // inbox moves it into the buyer's thread.
  `CREATE TABLE IF NOT EXISTS appointment_reminders (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    appointment_id TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    channel TEXT NOT NULL DEFAULT 'sms',
    hours_before INTEGER NOT NULL DEFAULT 24,
    body TEXT NOT NULL,
    due_at INTEGER NOT NULL,
    sent_at INTEGER,
    canceled_at INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS appointment_reminders_owner ON appointment_reminders(owner_sub, sent_at, canceled_at, due_at)`,
  `CREATE INDEX IF NOT EXISTS appointment_reminders_appointment ON appointment_reminders(owner_sub, appointment_id)`,
]

// Columns and data fixes for workspaces created by an earlier version. Each one
// runs on its own because D1 has no ADD COLUMN IF NOT EXISTS, and a repeat must
// not fail the request.
const MIGRATIONS = [
  `ALTER TABLE contacts ADD COLUMN source TEXT`,
  `ALTER TABLE contacts ADD COLUMN interest TEXT`,
  `ALTER TABLE contacts ADD COLUMN trade_in TEXT`,
  `ALTER TABLE deals ADD COLUMN vehicle_id TEXT`,
  `ALTER TABLE deals ADD COLUMN trade_in_value INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE booking_settings ADD COLUMN reminder_hours INTEGER NOT NULL DEFAULT 24`,
  `ALTER TABLE workspaces ADD COLUMN reminder_hours INTEGER NOT NULL DEFAULT 24`,
  // The lead time moved from the booking page to the workspace. Copy a custom
  // legacy value once, then reset the old column so a later boot cannot undo
  // a setting the owner changed in Settings.
  `UPDATE workspaces SET reminder_hours = COALESCE((SELECT bs.reminder_hours FROM booking_settings bs WHERE bs.owner_sub = workspaces.owner_sub AND bs.reminder_hours != 24), reminder_hours)`,
  `UPDATE booking_settings SET reminder_hours = 24`,
  `ALTER TABLE appointment_reminders ADD COLUMN starts_at INTEGER NOT NULL DEFAULT 0`,
  `UPDATE deals SET stage = 'contacted' WHERE stage = 'qualified'`,
  `UPDATE deals SET stage = 'appointment' WHERE stage = 'proposal'`,
  `UPDATE deals SET stage = 'sold' WHERE stage = 'won'`,
]

const ready = new WeakMap<D1Database, Promise<void>>()

export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      .then(async () => {
        for (const sql of MIGRATIONS) {
          try {
            await db.prepare(sql).run()
          } catch {
            // Column already exists, or the rows are already moved.
          }
        }
      })
      .catch((error) => {
        ready.delete(db)
        throw error
      })
    ready.set(db, pending)
  }
  return pending
}

/** Rejects early with a clear message when the database binding is missing. */
export const requireDb: MiddlewareHandler<AppContext> = async (c, next) => {
  const db = c.env.DB
  if (!db) {
    return c.json(
      { error: 'database_missing', message: 'No database is attached yet. Add D1 storage named DB and redeploy.' },
      503,
    )
  }
  await ensureSchema(db)
  c.set('db', db)
  await next()
}

export const id = () => crypto.randomUUID()
export const now = () => Date.now()

export function hueFor(text: string): number {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

type Row = Record<string, unknown>

export function mapCompany(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    domain: (r.domain as string | null) ?? null,
    industry: (r.industry as string | null) ?? null,
    size: (r.size as string | null) ?? null,
    location: (r.location as string | null) ?? null,
    hue: Number(r.hue ?? 220),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    ...(r.contact_count !== undefined ? { contactCount: Number(r.contact_count) } : {}),
    ...(r.deal_count !== undefined ? { dealCount: Number(r.deal_count) } : {}),
    ...(r.open_value !== undefined ? { openValue: Number(r.open_value ?? 0) } : {}),
  }
}

export function mapContact(r: Row) {
  return {
    id: r.id as string,
    companyId: (r.company_id as string | null) ?? null,
    companyName: (r.company_name as string | null) ?? null,
    firstName: r.first_name as string,
    lastName: (r.last_name as string) ?? '',
    email: (r.email as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    title: (r.title as string | null) ?? null,
    status: r.status as 'lead' | 'active' | 'customer' | 'churned',
    source: (r.source as string | null) ?? null,
    interest: (r.interest as string | null) ?? null,
    tradeIn: (r.trade_in as string | null) ?? null,
    avatarKey: (r.avatar_key as string | null) ?? null,
    hue: Number(r.hue ?? 220),
    lastActivityAt: Number(r.last_activity_at),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapDeal(r: Row) {
  return {
    id: r.id as string,
    title: r.title as string,
    companyId: (r.company_id as string | null) ?? null,
    companyName: (r.company_name as string | null) ?? null,
    contactId: (r.contact_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    contactHue: r.contact_hue === null || r.contact_hue === undefined ? null : Number(r.contact_hue),
    vehicleId: (r.vehicle_id as string | null) ?? null,
    vehicleLabel: (r.vehicle_label as string | null) ?? null,
    tradeInValue: Number(r.trade_in_value ?? 0),
    value: Number(r.value ?? 0),
    stage: r.stage as 'new' | 'contacted' | 'appointment' | 'showed' | 'negotiation' | 'sold' | 'lost',
    position: Number(r.position ?? 0),
    closeDate: (r.close_date as string | null) ?? null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapActivity(r: Row) {
  return {
    id: r.id as string,
    kind: r.kind as 'note' | 'call' | 'email' | 'sms' | 'meeting' | 'stage' | 'file' | 'created',
    body: r.body as string,
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    companyId: (r.company_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    dealTitle: (r.deal_title as string | null) ?? null,
    createdAt: Number(r.created_at),
  }
}

export function mapTask(r: Row) {
  return {
    id: r.id as string,
    title: r.title as string,
    dueAt: r.due_at === null || r.due_at === undefined ? null : Number(r.due_at),
    doneAt: r.done_at === null || r.done_at === undefined ? null : Number(r.done_at),
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    dealTitle: (r.deal_title as string | null) ?? null,
    createdAt: Number(r.created_at),
  }
}

export function mapFile(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    size: Number(r.size),
    mime: r.mime as string,
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    companyId: (r.company_id as string | null) ?? null,
    createdAt: Number(r.created_at),
  }
}

export function mapVehicle(r: Row) {
  return {
    id: r.id as string,
    stockNo: r.stock_no as string,
    vin: (r.vin as string | null) ?? null,
    year: Number(r.year),
    make: r.make as string,
    model: r.model as string,
    trim: (r.trim as string | null) ?? null,
    body: (r.body as string | null) ?? null,
    color: (r.color as string | null) ?? null,
    price: Number(r.price ?? 0),
    cost: Number(r.cost ?? 0),
    mileage: Number(r.mileage ?? 0),
    status: r.status as 'available' | 'pending' | 'sold' | 'in_service',
    location: (r.location as string | null) ?? null,
    daysOnLot: Math.max(0, Math.floor((Date.now() - Number(r.created_at)) / 86_400_000)),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapConversation(r: Row) {
  return {
    id: r.id as string,
    contactId: r.contact_id as string,
    contactName: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || 'Unknown',
    contactHue: Number(r.hue ?? 220),
    channel: r.channel as 'sms' | 'email',
    unread: Number(r.unread ?? 0),
    subject: (r.subject as string | null) ?? null,
    lastMessage: (r.last_message as string) ?? '',
    lastMessageAt: Number(r.last_message_at),
    createdAt: Number(r.created_at),
  }
}

export function mapMessage(r: Row) {
  return {
    id: r.id as string,
    conversationId: r.conversation_id as string,
    direction: r.direction as 'in' | 'out',
    body: r.body as string,
    createdAt: Number(r.created_at),
  }
}

export function mapAppointment(r: Row) {
  return {
    id: r.id as string,
    contactId: (r.contact_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    contactHue: r.contact_hue === null || r.contact_hue === undefined ? null : Number(r.contact_hue),
    vehicleId: (r.vehicle_id as string | null) ?? null,
    vehicleLabel: (r.vehicle_label as string | null) ?? null,
    kind: r.kind as 'test_drive' | 'service' | 'delivery' | 'call',
    startsAt: Number(r.starts_at),
    durationMin: Number(r.duration_min ?? 45),
    status: r.status as 'scheduled' | 'confirmed' | 'showed' | 'no_show' | 'canceled',
    notes: (r.notes as string | null) ?? null,
    reminderAt: r.reminder_at === null || r.reminder_at === undefined ? null : Number(r.reminder_at),
    createdAt: Number(r.created_at),
  }
}

export function mapAutomation(r: Row) {
  let steps: { channel: 'sms' | 'email' | 'wait'; delayHours: number; body: string }[] = []
  try {
    const parsed = JSON.parse((r.steps as string) || '[]')
    if (Array.isArray(parsed)) steps = parsed
  } catch {
    steps = []
  }
  return {
    id: r.id as string,
    name: r.name as string,
    trigger: r.trigger as string,
    active: Number(r.active) === 1,
    runs: Number(r.runs ?? 0),
    replies: Number(r.replies ?? 0),
    steps,
    createdAt: Number(r.created_at),
  }
}

export function mapReview(r: Row) {
  return {
    id: r.id as string,
    contactId: (r.contact_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    contactHue: r.contact_hue === null || r.contact_hue === undefined ? null : Number(r.contact_hue),
    rating: Number(r.rating ?? 0),
    body: (r.body as string | null) ?? null,
    reply: (r.reply as string | null) ?? null,
    source: r.source as 'google' | 'facebook' | 'yelp',
    status: r.status as 'requested' | 'received' | 'replied',
    createdAt: Number(r.created_at),
    repliedAt: r.replied_at === null || r.replied_at === undefined ? null : Number(r.replied_at),
  }
}

export function mapAuctionPurchase(r: Row) {
  const price = Number(r.price ?? 0)
  const fees = Number(r.fees ?? 0)
  const downPayment = Number(r.down_payment ?? 0)
  const financed = Number(r.financed ?? 0) === 1
  const months = Number(r.term_months ?? 0)
  const annualRate = Number(r.annual_rate ?? 0)
  const amountFinanced = Math.max(0, price + fees - downPayment)
  return {
    id: r.id as string,
    vehicleId: (r.vehicle_id as string | null) ?? null,
    vehicleLabel: (r.vehicle_label as string | null) ?? null,
    title: r.title as string,
    auction: (r.auction as string | null) ?? null,
    lotNo: (r.lot_no as string | null) ?? null,
    purchaseDate: r.purchase_date as string,
    price,
    fees,
    downPayment,
    financed,
    lender: (r.lender as string | null) ?? null,
    annualRate,
    termMonths: months,
    startDate: (r.start_date as string | null) ?? null,
    amountFinanced,
    monthlyPayment: financed && amountFinanced > 0 && months > 0 ? monthlyPayment(amountFinanced, annualRate, months) : null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapVendor(r: Row) {
  let skills: string[] = []
  try {
    const parsed = JSON.parse((r.skills as string) || '[]')
    if (Array.isArray(parsed)) skills = parsed.filter((s): s is string => typeof s === 'string')
  } catch {
    skills = []
  }
  const ratingCount = Number(r.rating_count ?? 0)
  return {
    id: r.id as string,
    name: r.name as string,
    business: (r.business as string) ?? '',
    category: r.category as 'tires' | 'headlight' | 'body_detail' | 'glass' | 'pdr' | 'upholstery' | 'mobile_mechanic' | 'keys',
    headline: (r.headline as string) ?? '',
    bio: (r.bio as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    email: (r.email as string | null) ?? null,
    area: (r.area as string | null) ?? null,
    travelRadius: Number(r.travel_radius ?? 20),
    hourlyRate: Number(r.hourly_rate ?? 0),
    minHours: Number(r.min_hours ?? 1),
    available: Number(r.available ?? 1) === 1,
    skills,
    hue: Number(r.hue ?? 220),
    jobsDone: Number(r.jobs_done ?? 0),
    rating: ratingCount ? Number(r.rating) : null,
    ratingCount,
    nextAvailable: r.next_available === null || r.next_available === undefined ? null : Number(r.next_available),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapVendorSlot(r: Row) {
  return {
    id: r.id as string,
    vendorId: r.vendor_id as string,
    startsAt: Number(r.starts_at),
    durationMin: Number(r.duration_min ?? 120),
    note: (r.note as string | null) ?? null,
    booked: Number(r.booked ?? 0) === 1,
    createdAt: Number(r.created_at),
  }
}

export function mapMarketplaceJob(r: Row) {
  return {
    id: r.id as string,
    vendorId: r.vendor_id as string,
    vendorName: (r.vendor_name as string) ?? 'Vendor',
    vendorBusiness: (r.vendor_business as string | null) ?? null,
    vendorCategory: r.vendor_category as 'tires' | 'headlight' | 'body_detail' | 'glass' | 'pdr' | 'upholstery' | 'mobile_mechanic' | 'keys',
    vendorHue: Number(r.vendor_hue ?? 220),
    vehicleId: (r.vehicle_id as string | null) ?? null,
    vehicleLabel: (r.vehicle_label as string | null) ?? null,
    service: r.service as string,
    startsAt: Number(r.starts_at),
    durationMin: Number(r.duration_min ?? 120),
    rate: Number(r.rate ?? 0),
    total: Number(r.total ?? 0),
    status: r.status as 'requested' | 'accepted' | 'in_progress' | 'completed' | 'canceled',
    notes: (r.notes as string | null) ?? null,
    rating: r.rating === null || r.rating === undefined ? null : Number(r.rating),
    feedback: (r.feedback as string | null) ?? null,
    completedAt: r.completed_at === null || r.completed_at === undefined ? null : Number(r.completed_at),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export const CONTACT_SELECT = `
  SELECT c.*, co.name AS company_name
  FROM contacts c LEFT JOIN companies co ON co.id = c.company_id AND co.owner_sub = c.owner_sub`

export const DEAL_SELECT = `
  SELECT d.*, co.name AS company_name,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    ct.hue AS contact_hue,
    CASE WHEN v.id IS NULL THEN NULL ELSE v.year || ' ' || v.make || ' ' || v.model END AS vehicle_label
  FROM deals d
  LEFT JOIN companies co ON co.id = d.company_id AND co.owner_sub = d.owner_sub
  LEFT JOIN contacts ct ON ct.id = d.contact_id AND ct.owner_sub = d.owner_sub
  LEFT JOIN vehicles v ON v.id = d.vehicle_id AND v.owner_sub = d.owner_sub`

export const ACTIVITY_SELECT = `
  SELECT a.*,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    d.title AS deal_title
  FROM activities a
  LEFT JOIN contacts ct ON ct.id = a.contact_id AND ct.owner_sub = a.owner_sub
  LEFT JOIN deals d ON d.id = a.deal_id AND d.owner_sub = a.owner_sub`

export const TASK_SELECT = `
  SELECT t.*,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    d.title AS deal_title
  FROM tasks t
  LEFT JOIN contacts ct ON ct.id = t.contact_id AND ct.owner_sub = t.owner_sub
  LEFT JOIN deals d ON d.id = t.deal_id AND d.owner_sub = t.owner_sub`

export const CONVERSATION_SELECT = `
  SELECT cv.*, ct.first_name, ct.last_name, ct.hue
  FROM conversations cv
  JOIN contacts ct ON ct.id = cv.contact_id AND ct.owner_sub = cv.owner_sub`

export const APPOINTMENT_SELECT = `
  SELECT ap.*,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    ct.hue AS contact_hue,
    CASE WHEN v.id IS NULL THEN NULL ELSE v.year || ' ' || v.make || ' ' || v.model END AS vehicle_label,
    (SELECT MIN(r.due_at) FROM appointment_reminders r
      WHERE r.owner_sub = ap.owner_sub AND r.appointment_id = ap.id
        AND r.sent_at IS NULL AND r.canceled_at IS NULL) AS reminder_at
  FROM appointments ap
  LEFT JOIN contacts ct ON ct.id = ap.contact_id AND ct.owner_sub = ap.owner_sub
  LEFT JOIN vehicles v ON v.id = ap.vehicle_id AND v.owner_sub = ap.owner_sub`

export const AUCTION_SELECT = `
  SELECT ap.*,
    CASE WHEN v.id IS NULL THEN NULL ELSE v.year || ' ' || v.make || ' ' || v.model END AS vehicle_label
  FROM auction_purchases ap
  LEFT JOIN vehicles v ON v.id = ap.vehicle_id AND v.owner_sub = ap.owner_sub`

export const VENDOR_SELECT = `
  SELECT v.*,
    (SELECT COUNT(*) FROM vendor_jobs j WHERE j.owner_sub = v.owner_sub AND j.vendor_id = v.id AND j.status = 'completed') AS jobs_done,
    (SELECT COALESCE(AVG(j.rating), 0) FROM vendor_jobs j WHERE j.owner_sub = v.owner_sub AND j.vendor_id = v.id AND j.rating > 0) AS rating,
    (SELECT COUNT(*) FROM vendor_jobs j WHERE j.owner_sub = v.owner_sub AND j.vendor_id = v.id AND j.rating > 0) AS rating_count,
    (SELECT MIN(s.starts_at) FROM vendor_slots s
      WHERE s.owner_sub = v.owner_sub AND s.vendor_id = v.id
        AND s.starts_at > CAST(strftime('%s','now') AS INTEGER) * 1000
        AND NOT EXISTS (
          SELECT 1 FROM vendor_jobs j2
          WHERE j2.owner_sub = s.owner_sub AND j2.vendor_id = s.vendor_id AND j2.starts_at = s.starts_at AND j2.status != 'canceled'
        )) AS next_available
  FROM vendors v`

export const VENDOR_SLOT_SELECT = `
  SELECT s.*,
    EXISTS (
      SELECT 1 FROM vendor_jobs j
      WHERE j.owner_sub = s.owner_sub AND j.vendor_id = s.vendor_id AND j.starts_at = s.starts_at AND j.status != 'canceled'
    ) AS booked
  FROM vendor_slots s`

export const VENDOR_JOB_SELECT = `
  SELECT j.*, v.name AS vendor_name, v.business AS vendor_business, v.category AS vendor_category, v.hue AS vendor_hue,
    CASE WHEN veh.id IS NULL THEN NULL ELSE veh.year || ' ' || veh.make || ' ' || veh.model END AS vehicle_label
  FROM vendor_jobs j
  LEFT JOIN vendors v ON v.id = j.vendor_id AND v.owner_sub = j.owner_sub
  LEFT JOIN vehicles veh ON veh.id = j.vehicle_id AND veh.owner_sub = j.owner_sub`

export function mapBookingPage(r: Row): BookingPage {
  let weekdays: number[] = []
  try {
    const parsed = JSON.parse((r.weekdays as string) || '[]')
    if (Array.isArray(parsed)) {
      weekdays = [...new Set(parsed.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort()
    }
  } catch {
    weekdays = []
  }
  return {
    token: r.token as string,
    active: Number(r.active ?? 0) === 1,
    timezone: (r.timezone as string) || 'America/New_York',
    weekdays,
    startMin: Number(r.start_min ?? 540),
    endMin: Number(r.end_min ?? 1080),
    slotMin: Number(r.slot_min ?? 45),
    leadMin: Number(r.lead_min ?? 120),
    daysAhead: Number(r.days_ahead ?? 14),
    reminderHours: Number(r.reminder_hours ?? 24),
    updatedAt: Number(r.updated_at),
  }
}

export function mapAiAgent(r: Row) {
  const list = (value: unknown): string[] => {
    try {
      const parsed = JSON.parse((value as string) || '[]')
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    } catch {
      return []
    }
  }
  let followUps: { delayMinutes: number; body: string }[] = []
  try {
    const parsed = JSON.parse((r.follow_ups as string) || '[]')
    if (Array.isArray(parsed)) {
      followUps = parsed
        .filter((item) => item && typeof item === 'object')
        .map((item: { delayMinutes?: unknown; body?: unknown }) => ({
          delayMinutes: Math.max(1, Number(item.delayMinutes) || 60),
          body: typeof item.body === 'string' ? item.body.slice(0, 600) : '',
        }))
        .slice(0, 5)
    }
  } catch {
    followUps = []
  }
  return {
    id: r.id as string,
    name: (r.name as string) || 'Receptionist',
    businessName: (r.business_name as string) ?? '',
    mode: (r.mode as 'autopilot' | 'suggestive' | 'off') ?? 'autopilot',
    active: Number(r.active ?? 0) === 1,
    greeting: (r.greeting as string) ?? '',
    personality: (r.personality as string) ?? '',
    goal: (r.goal as string) ?? '',
    extraInfo: (r.extra_info as string) ?? '',
    hours: (r.hours as string) ?? '',
    responseDelaySec: Number(r.response_delay_sec ?? 8),
    maxMessages: Number(r.max_messages ?? 15),
    stopPhrases: list(r.stop_phrases),
    handoverPhrases: list(r.handover_phrases),
    followUpEnabled: Number(r.follow_up_enabled ?? 1) === 1,
    followUps,
    widgetKey: r.widget_key as string,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapAiKnowledge(r: Row) {
  return {
    id: r.id as string,
    kind: (r.kind as 'text' | 'faq') ?? 'text',
    title: r.title as string,
    question: (r.question as string | null) ?? null,
    body: r.body as string,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapAiSession(r: Row) {
  return {
    id: r.id as string,
    visitorName: (r.visitor_name as string | null) ?? null,
    visitorPhone: (r.visitor_phone as string | null) ?? null,
    visitorEmail: (r.visitor_email as string | null) ?? null,
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    pageUrl: (r.page_url as string | null) ?? null,
    status: (r.status as 'bot' | 'needs_human' | 'human' | 'closed') ?? 'bot',
    turns: Number(r.turns ?? 0),
    lastMessage: (r.last_message as string) ?? '',
    lastMessageAt: Number(r.last_message_at),
    createdAt: Number(r.created_at),
  }
}

export function mapAiMessage(r: Row) {
  return {
    id: r.id as string,
    sessionId: r.session_id as string,
    role: (r.role as 'visitor' | 'bot' | 'human' | 'system') ?? 'bot',
    body: r.body as string,
    createdAt: Number(r.created_at),
  }
}

export const AI_SESSION_SELECT = `
  SELECT s.*, (SELECT body FROM ai_messages m WHERE m.owner_sub = s.owner_sub AND m.session_id = s.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
  FROM ai_sessions s`

export const REVIEW_SELECT = `
  SELECT rv.*,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    ct.hue AS contact_hue
  FROM reviews rv
  LEFT JOIN contacts ct ON ct.id = rv.contact_id AND ct.owner_sub = rv.owner_sub`
