import { planReminder, validTimezone } from '../shared/booking'
import { id, now } from './db'

// Appointment reminders. A reminder is queued when an appointment is made or
// moved, and released into the buyer's thread when it is due. The inbox and the
// overview call the release, so no scheduler is needed: the first look after
// the due time moves the message. Real SMS and email delivery is still open;
// this puts the words in front of the person who can send them.

export async function cancelReminders(db: D1Database, owner: string, appointmentId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE appointment_reminders SET canceled_at = ?
       WHERE owner_sub = ? AND appointment_id = ? AND sent_at IS NULL AND canceled_at IS NULL`,
    )
    .bind(now(), owner, appointmentId)
    .run()
}

/** Cancels every reminder that has not gone out yet. */
export async function cancelOwnerReminders(db: D1Database, owner: string): Promise<void> {
  await db
    .prepare(
      `UPDATE appointment_reminders SET canceled_at = ?
       WHERE owner_sub = ? AND sent_at IS NULL AND canceled_at IS NULL`,
    )
    .bind(now(), owner)
    .run()
}

export async function deleteReminders(db: D1Database, owner: string, appointmentId: string): Promise<void> {
  await db.prepare(`DELETE FROM appointment_reminders WHERE owner_sub = ? AND appointment_id = ?`).bind(owner, appointmentId).run()
}

/**
 * Replaces the pending reminder for one appointment. The settings hold the
 * lead time; a canceled, closed or past appointment gets none. A reminder that
 * already went out for the same start time is not sent again, so confirming a
 * drive or editing its notes cannot produce a duplicate. Returns the due time.
 */
export async function queueReminder(
  db: D1Database,
  owner: string,
  appointmentId: string,
  timezoneHint?: string,
): Promise<number | null> {
  const t = now()
  await cancelReminders(db, owner, appointmentId)

  const row = await db
    .prepare(
      `SELECT ap.*, ct.first_name, ct.last_name, ct.phone, ct.email,
        CASE WHEN v.id IS NULL THEN NULL ELSE v.year || ' ' || v.make || ' ' || v.model END AS vehicle_label,
        ws.name AS business_name,
        bs.timezone AS page_timezone,
        COALESCE(bs.reminder_hours, 24) AS reminder_hours
       FROM appointments ap
       LEFT JOIN contacts ct ON ct.id = ap.contact_id AND ct.owner_sub = ap.owner_sub
       LEFT JOIN vehicles v ON v.id = ap.vehicle_id AND v.owner_sub = ap.owner_sub
       LEFT JOIN workspaces ws ON ws.owner_sub = ap.owner_sub
       LEFT JOIN booking_settings bs ON bs.owner_sub = ap.owner_sub
       WHERE ap.owner_sub = ? AND ap.id = ?`,
    )
    .bind(owner, appointmentId)
    .first<Record<string, unknown>>()
  if (!row || !row.contact_id) return null
  if (row.status !== 'scheduled' && row.status !== 'confirmed') return null

  const startsAt = Number(row.starts_at)
  if (!Number.isFinite(startsAt) || startsAt <= t) return null

  const alreadySent = await db
    .prepare(
      `SELECT 1 AS n FROM appointment_reminders
       WHERE owner_sub = ? AND appointment_id = ? AND sent_at IS NOT NULL AND starts_at = ? LIMIT 1`,
    )
    .bind(owner, appointmentId, startsAt)
    .first()
  if (alreadySent) return null

  // The lot's booking page holds its real zone. A hand-made appointment can
  // pass the browser's zone. Without either, the message leaves out the clock
  // time instead of guessing a zone.
  const pageZone = typeof row.page_timezone === 'string' ? row.page_timezone : ''
  const timezone = validTimezone(pageZone) ? pageZone : timezoneHint && validTimezone(timezoneHint) ? timezoneHint : null

  const hoursBefore = Number(row.reminder_hours ?? 24)
  const plan = planReminder({
    startsAt,
    now: t,
    hoursBefore,
    contactName: `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim(),
    businessName: String(row.business_name ?? 'the dealership'),
    vehicleLabel: (row.vehicle_label as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    timezone,
    kind: String(row.kind ?? 'test_drive'),
  })
  if (!plan) return null

  await db
    .prepare(
      `INSERT INTO appointment_reminders (id, owner_sub, appointment_id, contact_id, starts_at, channel, hours_before, body, due_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id(), owner, appointmentId, String(row.contact_id), startsAt, plan.channel, hoursBefore, plan.body, plan.dueAt, t)
    .run()
  return plan.dueAt
}

/**
 * Requeues every future appointment after the owner changes the lead time, so
 * the setting applies to drives that are already on the calendar.
 */
export async function rescheduleReminders(db: D1Database, owner: string): Promise<void> {
  await cancelOwnerReminders(db, owner)
  const rows = await db
    .prepare(
      `SELECT id FROM appointments
       WHERE owner_sub = ? AND status IN ('scheduled', 'confirmed') AND starts_at > ?
       ORDER BY starts_at ASC LIMIT 200`,
    )
    .bind(owner, now())
    .all()
  for (const row of rows.results as { id: string }[]) {
    await queueReminder(db, owner, row.id)
  }
}

/** Moves every due reminder into the buyer's thread and marks it sent. */
export async function releaseDueReminders(db: D1Database, owner: string): Promise<void> {
  const t = now()

  // A drive that was canceled, or has already started, must not remind late.
  await db
    .prepare(
      `UPDATE appointment_reminders SET canceled_at = ?
       WHERE owner_sub = ? AND sent_at IS NULL AND canceled_at IS NULL AND appointment_id IN (
         SELECT id FROM appointments WHERE owner_sub = ? AND (status = 'canceled' OR starts_at <= ?)
       )`,
    )
    .bind(t, owner, owner, t)
    .run()

  const due = await db
    .prepare(
      `SELECT * FROM appointment_reminders
       WHERE owner_sub = ? AND sent_at IS NULL AND canceled_at IS NULL AND due_at <= ?
       ORDER BY due_at ASC LIMIT 25`,
    )
    .bind(owner, t)
    .all()
  const rows = due.results as Record<string, unknown>[]
  if (!rows.length) return

  for (const row of rows) {
    // Claim first, so two requests in flight cannot send the same reminder.
    const claimed = await db
      .prepare(`UPDATE appointment_reminders SET sent_at = ? WHERE owner_sub = ? AND id = ? AND sent_at IS NULL`)
      .bind(t, owner, String(row.id))
      .run()
    if (!claimed.meta.changes) continue

    const contactId = String(row.contact_id)
    const channel = row.channel === 'email' ? 'email' : 'sms'
    const body = String(row.body)
    const at = Number(row.due_at)
    const existing = await db
      .prepare(
        `SELECT id FROM conversations WHERE owner_sub = ? AND contact_id = ? AND channel = ?
         ORDER BY last_message_at DESC LIMIT 1`,
      )
      .bind(owner, contactId, channel)
      .first<{ id: string }>()
    const conversationId = existing?.id ?? id()

    const statements: D1PreparedStatement[] = []
    if (!existing) {
      statements.push(
        db
          .prepare(
            `INSERT INTO conversations (id, owner_sub, contact_id, channel, unread, last_message, last_message_at, created_at)
             VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
          )
          .bind(conversationId, owner, contactId, channel, body, at, at),
      )
    }
    statements.push(
      db
        .prepare(`INSERT INTO messages (id, owner_sub, conversation_id, direction, body, created_at) VALUES (?, ?, ?, 'out', ?, ?)`)
        .bind(String(row.id), owner, conversationId, body, at),
      // A reminder going out does not read the buyer's waiting messages, so
      // the unread count stays as it was.
      db
        .prepare(
          `UPDATE conversations SET
             last_message = CASE WHEN last_message_at <= ? THEN ? ELSE last_message END,
             last_message_at = CASE WHEN last_message_at <= ? THEN ? ELSE last_message_at END
           WHERE owner_sub = ? AND id = ?`,
        )
        .bind(at, body, at, at, owner, conversationId),
      db
        .prepare(`UPDATE contacts SET last_activity_at = CASE WHEN last_activity_at < ? THEN ? ELSE last_activity_at END WHERE owner_sub = ? AND id = ?`)
        .bind(at, at, owner, contactId),
    )
    await db.batch(statements)
  }
}
