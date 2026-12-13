import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'

import { slotLabel } from '../src/shared/booking'
import {
  cancelOwnerReminders,
  deleteReminders,
  queueReminder,
  releaseDueReminders,
  rescheduleReminders,
} from '../src/worker/reminders'

// A small D1 stand-in on top of an in-memory SQLite database, so the reminder
// lifecycle runs against real SQL instead of a fake that only checks calls.
class Statement {
  constructor(
    private db: Database,
    private sql: string,
    private args: unknown[] = [],
  ) {}

  bind(...args: unknown[]) {
    return new Statement(this.db, this.sql, args)
  }

  async first<T>() {
    return (this.db.query(this.sql).get(...this.args) as T | undefined) ?? null
  }

  async all() {
    return { results: this.db.query(this.sql).all(...this.args), success: true, meta: {} }
  }

  async run() {
    const result = this.db.query(this.sql).run(...this.args)
    return { success: true, meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } }
  }
}

class MemoryD1 {
  readonly sqlite = new Database(':memory:')

  prepare(sql: string) {
    return new Statement(this.sqlite, sql)
  }

  async batch(statements: Statement[]) {
    const results = []
    for (const statement of statements) results.push(await statement.run())
    return results
  }
}

const OWNER = 'u_owner'
const CONTACT = 'ct_1'
const APPOINTMENT = 'ap_1'
const HOUR = 3_600_000

function setup() {
  const memory = new MemoryD1()
  const db = memory as unknown as D1Database
  memory.sqlite.exec(`
    CREATE TABLE workspaces (owner_sub TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE contacts (
      id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, first_name TEXT NOT NULL,
      last_name TEXT NOT NULL DEFAULT '', phone TEXT, email TEXT,
      last_activity_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE vehicles (id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, year INTEGER, make TEXT, model TEXT);
    CREATE TABLE appointments (
      id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, contact_id TEXT, vehicle_id TEXT,
      kind TEXT NOT NULL DEFAULT 'test_drive', starts_at INTEGER NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 45, status TEXT NOT NULL DEFAULT 'scheduled',
      notes TEXT, created_at INTEGER NOT NULL
    );
    CREATE TABLE booking_settings (
      owner_sub TEXT PRIMARY KEY, token TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      timezone TEXT NOT NULL DEFAULT 'America/New_York', weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]',
      start_min INTEGER NOT NULL DEFAULT 540, end_min INTEGER NOT NULL DEFAULT 1080,
      slot_min INTEGER NOT NULL DEFAULT 45, lead_min INTEGER NOT NULL DEFAULT 120,
      days_ahead INTEGER NOT NULL DEFAULT 14, reminder_hours INTEGER NOT NULL DEFAULT 24,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE appointment_reminders (
      id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, appointment_id TEXT NOT NULL,
      contact_id TEXT NOT NULL, starts_at INTEGER NOT NULL, channel TEXT NOT NULL DEFAULT 'sms',
      hours_before INTEGER NOT NULL DEFAULT 24, body TEXT NOT NULL, due_at INTEGER NOT NULL,
      sent_at INTEGER, canceled_at INTEGER, created_at INTEGER NOT NULL
    );
    CREATE TABLE conversations (
      id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, contact_id TEXT NOT NULL, channel TEXT NOT NULL,
      subject TEXT, unread INTEGER NOT NULL DEFAULT 0, last_message TEXT NOT NULL,
      last_message_at INTEGER NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE messages (
      id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, conversation_id TEXT NOT NULL,
      direction TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL
    );
  `)
  const t = Date.now() - 30 * 24 * HOUR
  memory.sqlite
    .query(`INSERT INTO workspaces (owner_sub, name) VALUES (?, ?)`)
    .run(OWNER, 'Pitlane Motors')
  memory.sqlite
    .query(`INSERT INTO contacts (id, owner_sub, first_name, last_name, phone, email) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(CONTACT, OWNER, 'Maya', 'Chen', '555-0142', null)
  memory.sqlite
    .query(
      `INSERT INTO booking_settings (owner_sub, token, timezone, reminder_hours, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(OWNER, 'token-1', 'America/Los_Angeles', 24, t, t)
  return { memory, db, sqlite: memory.sqlite }
}

async function addAppointment(db: D1Database, startsAt: number) {
  await db
    .prepare(
      `INSERT INTO appointments (id, owner_sub, contact_id, vehicle_id, kind, starts_at, duration_min, status, notes, created_at)
       VALUES (?, ?, ?, NULL, 'test_drive', ?, 45, 'scheduled', NULL, ?)`,
    )
    .bind(APPOINTMENT, OWNER, CONTACT, startsAt, Date.now())
    .run()
}

const count = (sqlite: Database, sql: string) => (sqlite.query(sql).get() as { n: number }).n

describe('appointment reminder lifecycle', () => {
  test('a due reminder lands in the buyer thread with the lot zone, and an edit does not repeat it', async () => {
    const { db, sqlite } = setup()
    const startsAt = Date.now() + 2 * HOUR
    await addAppointment(db, startsAt)

    const dueAt = await queueReminder(db, OWNER, APPOINTMENT, 'America/New_York')
    expect(dueAt).not.toBeNull()
    expect(dueAt!).toBeLessThanOrEqual(Date.now())

    const queued = sqlite.query(`SELECT * FROM appointment_reminders`).get() as Record<string, unknown>
    expect(queued.starts_at).toBe(startsAt)
    // The booking page's zone wins over the browser hint.
    expect(String(queued.body)).toContain(slotLabel(startsAt, 'America/Los_Angeles'))

    await releaseDueReminders(db, OWNER)
    const message = sqlite.query(`SELECT * FROM messages`).get() as Record<string, unknown>
    expect(String(message.body)).toContain('Pitlane Motors')
    expect(count(sqlite, `SELECT COUNT(*) AS n FROM appointment_reminders WHERE sent_at IS NOT NULL`)).toBe(1)

    // Confirming the drive or editing notes must not send a second reminder.
    sqlite.query(`UPDATE appointments SET status = 'confirmed'`).run()
    expect(await queueReminder(db, OWNER, APPOINTMENT)).toBeNull()
    expect(count(sqlite, `SELECT COUNT(*) AS n FROM appointment_reminders WHERE sent_at IS NULL`)).toBe(0)
  })

  test('a moved drive gets a new reminder, and a canceled drive gets none', async () => {
    const { db, sqlite } = setup()
    const startsAt = Date.now() + 2 * HOUR
    await addAppointment(db, startsAt)
    await queueReminder(db, OWNER, APPOINTMENT)
    await releaseDueReminders(db, OWNER)

    const moved = startsAt + 24 * HOUR
    sqlite.query(`UPDATE appointments SET starts_at = ? WHERE id = ?`).run(moved, APPOINTMENT)
    expect(await queueReminder(db, OWNER, APPOINTMENT)).not.toBeNull()
    expect(count(sqlite, `SELECT COUNT(*) AS n FROM appointment_reminders WHERE sent_at IS NULL`)).toBe(1)

    sqlite.query(`UPDATE appointments SET status = 'canceled' WHERE id = ?`).run(APPOINTMENT)
    expect(await queueReminder(db, OWNER, APPOINTMENT)).toBeNull()
    expect(count(sqlite, `SELECT COUNT(*) AS n FROM appointment_reminders WHERE sent_at IS NULL AND canceled_at IS NULL`)).toBe(0)
  })

  test('a new lead time moves what waits, and off cancels it', async () => {
    const { db, sqlite } = setup()
    const startsAt = Date.now() + 3 * 24 * HOUR
    await addAppointment(db, startsAt)

    sqlite.query(`UPDATE booking_settings SET reminder_hours = 48`).run()
    expect(await queueReminder(db, OWNER, APPOINTMENT)).toBe(startsAt - 48 * HOUR)

    sqlite.query(`UPDATE booking_settings SET reminder_hours = 24`).run()
    await rescheduleReminders(db, OWNER)
    const pending = sqlite
      .query(`SELECT due_at FROM appointment_reminders WHERE sent_at IS NULL AND canceled_at IS NULL`)
      .all() as { due_at: number }[]
    expect(pending).toHaveLength(1)
    expect(pending[0].due_at).toBe(startsAt - 24 * HOUR)

    sqlite.query(`UPDATE booking_settings SET reminder_hours = 0`).run()
    await cancelOwnerReminders(db, OWNER)
    expect(count(sqlite, `SELECT COUNT(*) AS n FROM appointment_reminders WHERE sent_at IS NULL AND canceled_at IS NULL`)).toBe(0)
    expect(await queueReminder(db, OWNER, APPOINTMENT)).toBeNull()
  })

  test('a reminder keeps the unread count, and deleting a drive removes its reminders', async () => {
    const { db, sqlite } = setup()
    const startsAt = Date.now() + 2 * HOUR
    await addAppointment(db, startsAt)
    sqlite
      .query(
        `INSERT INTO conversations (id, owner_sub, contact_id, channel, unread, last_message, last_message_at, created_at)
         VALUES ('cv_1', ?, ?, 'sms', 2, 'Where is my car?', ?, ?)`,
      )
      .run(OWNER, CONTACT, Date.now() - 1000, Date.now() - 1000)

    await queueReminder(db, OWNER, APPOINTMENT)
    await releaseDueReminders(db, OWNER)

    const conversation = sqlite.query(`SELECT * FROM conversations WHERE id = 'cv_1'`).get() as Record<string, unknown>
    expect(conversation.unread).toBe(2)
    expect(String(conversation.last_message)).toContain('Pitlane Motors')

    await deleteReminders(db, OWNER, APPOINTMENT)
    expect(count(sqlite, `SELECT COUNT(*) AS n FROM appointment_reminders`)).toBe(0)
  })
})
