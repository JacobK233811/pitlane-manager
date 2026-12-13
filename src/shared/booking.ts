// Booking rules and the slot math used by both the API and the public page.
// The lot's weekly hours are in its own time zone; each open slot is turned into
// a real instant, checked against the appointments already on the calendar, and
// returned to the page. No calendar provider is involved.

import type { BookingDay } from './types'

export const DAY_MS = 86_400_000
export const MINUTE_MS = 60_000

export interface BookingRules {
  timezone: string
  weekdays: number[]
  /** Minutes after midnight in the lot's time zone. */
  startMin: number
  endMin: number
  slotMin: number
  /** Notice before a slot can be booked, in minutes. */
  leadMin: number
  daysAhead: number
}

export interface BusyAppointment {
  startsAt: number
  durationMin: number
}

export const BOOKING_DEFAULTS: BookingRules = {
  timezone: 'America/New_York',
  // Monday to Saturday. A car lot that opens on Sunday can tick it.
  weekdays: [1, 2, 3, 4, 5, 6],
  startMin: 9 * 60,
  endMin: 18 * 60,
  slotMin: 45,
  leadMin: 120,
  daysAhead: 14,
}

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const SLOT_OPTIONS = [15, 30, 45, 60, 90] as const
export const LEAD_OPTIONS = [0, 60, 120, 240, 1440] as const

// Common zones for a US car lot. A browser zone outside this list is added by
// the page, and the API accepts any valid IANA zone.
export const TIMEZONE_OPTIONS = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Toronto',
  'America/Vancouver',
  'UTC',
] as const

const pad = (value: number) => String(value).padStart(2, '0')

export function validTimezone(timezone: string): boolean {
  if (!timezone || timezone.length > 64) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(0)
    return true
  } catch {
    return false
  }
}

interface ClockParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function clockFormatter(timezone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timezone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    formatters.set(timezone, formatter)
  }
  return formatter
}

/** The wall clock in a zone at one instant. */
export function zonedParts(ts: number, timezone: string): ClockParts {
  const parts: Record<string, string> = {}
  for (const part of clockFormatter(timezone).formatToParts(new Date(ts))) {
    if (part.type !== 'literal') parts[part.type] = part.value
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  }
}

/**
 * One wall-clock time in a zone, as a UTC instant. The offset is read from the
 * zone itself, so daylight saving is handled. In the one-hour gap where a wall
 * time does not exist, the nearest real time is used.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  const actual = zonedParts(guess, timezone)
  const rendered = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute)
  return guess - (rendered - guess)
}

function overlaps(start: number, slotMin: number, busy: BusyAppointment[]): boolean {
  const end = start + slotMin * MINUTE_MS
  return busy.some((item) => {
    const otherEnd = item.startsAt + Math.max(1, item.durationMin) * MINUTE_MS
    return item.startsAt < end && otherEnd > start
  })
}

/** Open slots for the next `daysAhead` days, in the lot's time zone. */
export function buildBookingDays(
  rules: BookingRules,
  now: number,
  busy: BusyAppointment[] = [],
): BookingDay[] {
  const today = zonedParts(now, rules.timezone)
  const firstDay = Date.UTC(today.year, today.month - 1, today.day)
  const earliest = now + Math.max(0, rules.leadMin) * MINUTE_MS
  const days: BookingDay[] = []

  for (let offset = 0; offset < Math.max(1, rules.daysAhead); offset += 1) {
    const wall = new Date(firstDay + offset * DAY_MS)
    const year = wall.getUTCFullYear()
    const month = wall.getUTCMonth() + 1
    const day = wall.getUTCDate()
    const date = `${year}-${pad(month)}-${pad(day)}`
    const slots: number[] = []

    if (rules.weekdays.includes(wall.getUTCDay())) {
      for (let minute = rules.startMin; minute + rules.slotMin <= rules.endMin; minute += rules.slotMin) {
        const start = zonedTimeToUtc(year, month, day, Math.floor(minute / 60), minute % 60, rules.timezone)
        if (start < earliest) continue
        if (overlaps(start, rules.slotMin, busy)) continue
        slots.push(start)
        // A 24-hour day at 15-minute steps is 96 slots. The cap only stops a
        // bad rule set from making an endless day.
        if (slots.length >= 96) break
      }
    }

    days.push({ date, slots })
  }

  return days
}

/**
 * What an online booking does to the pipeline: open a card, move a new one
 * forward, or leave a deal that is already further along alone. The caller
 * filters out sold and lost deals first, so this only sees open stages.
 */
export function bookingDealStep(stage: string | null | undefined): 'create' | 'advance' | 'keep' {
  if (!stage) return 'create'
  if (stage === 'new' || stage === 'contacted') return 'advance'
  return 'keep'
}

/** True when a value is exactly one of the open slots. */
export function openSlot(days: BookingDay[], startsAt: number): boolean {
  return days.some((day) => day.slots.includes(startsAt))
}

/** "Fri, Dec 18, 10:00 AM" in the lot's zone. */
export function slotLabel(ts: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ts))
}

/** "Eastern Standard Time" in winter, "Eastern Daylight Time" in summer. */
export function timezoneLabel(timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'long',
    }).formatToParts(new Date())
    return parts.find((part) => part.type === 'timeZoneName')?.value ?? timezone
  } catch {
    return timezone
  }
}

/** "9:00 AM" for a minute count after midnight, used by the settings form. */
export function minuteLabel(minute: number): string {
  const safe = Math.max(0, Math.min(24 * 60, Math.round(minute)))
  if (safe === 24 * 60) return 'Midnight'
  const hour = Math.floor(safe / 60)
  const rest = safe % 60
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return `${hour12}:${pad(rest)} ${suffix}`
}
