import { describe, expect, test } from 'bun:test'

import {
  BOOKING_DEFAULTS,
  bookingDealStep,
  buildBookingDays,
  minuteLabel,
  openSlot,
  slotLabel,
  validTimezone,
  zonedTimeToUtc,
  type BookingRules,
} from '../src/shared/booking'

// Thursday, 15 January 2026, 12:00 UTC = 07:00 in New York (EST).
const THURSDAY_7AM_EST = Date.UTC(2026, 0, 15, 12, 0)
// Thursday, 15 January 2026, 13:00 UTC = 08:00 in New York (EST).
const THURSDAY_8AM_EST = Date.UTC(2026, 0, 15, 13, 0)

const MORNINGS: BookingRules = {
  ...BOOKING_DEFAULTS,
  timezone: 'America/New_York',
  weekdays: [1, 2, 3, 4, 5],
  startMin: 9 * 60,
  endMin: 12 * 60,
  slotMin: 45,
  leadMin: 0,
  daysAhead: 7,
}

describe('booking time in the lot zone', () => {
  test('a wall time becomes the right instant in winter and summer', () => {
    expect(zonedTimeToUtc(2026, 1, 15, 9, 0, 'America/New_York')).toBe(Date.UTC(2026, 0, 15, 14, 0))
    expect(zonedTimeToUtc(2026, 7, 15, 9, 0, 'America/New_York')).toBe(Date.UTC(2026, 6, 15, 13, 0))
    expect(zonedTimeToUtc(2026, 1, 15, 9, 0, 'UTC')).toBe(Date.UTC(2026, 0, 15, 9, 0))
  })

  test('the day after the spring clock change still opens at 9', () => {
    // DST starts on 8 March 2026 in New York. 9:00 EDT is 13:00 UTC.
    expect(zonedTimeToUtc(2026, 3, 8, 9, 0, 'America/New_York')).toBe(Date.UTC(2026, 2, 8, 13, 0))
  })

  test('only real IANA zones pass', () => {
    expect(validTimezone('America/Chicago')).toBe(true)
    expect(validTimezone('Europe/London')).toBe(true)
    expect(validTimezone('Mars/Olympus')).toBe(false)
    expect(validTimezone('')).toBe(false)
  })
})

describe('open slots', () => {
  test('a weekday gives slots of the right length, and Sunday and Saturday stay closed', () => {
    const days = buildBookingDays(MORNINGS, THURSDAY_7AM_EST)
    expect(days).toHaveLength(7)
    expect(days[0].date).toBe('2026-01-15')
    // 9:00, 9:45, 10:30 and 11:15; the next would pass noon.
    expect(days[0].slots.map((slot) => new Date(slot).toISOString())).toEqual([
      '2026-01-15T14:00:00.000Z',
      '2026-01-15T14:45:00.000Z',
      '2026-01-15T15:30:00.000Z',
      '2026-01-15T16:15:00.000Z',
    ])
    // Saturday 17 and Sunday 18 January are not open.
    expect(days[2].slots).toHaveLength(0)
    expect(days[3].slots).toHaveLength(0)
    expect(days[4].slots).toHaveLength(4)
  })

  test('notice time hides the slots that are too soon', () => {
    const days = buildBookingDays({ ...MORNINGS, leadMin: 90 }, THURSDAY_8AM_EST)
    expect(days[0].slots).not.toContain(Date.UTC(2026, 0, 15, 14, 0))
    expect(days[0].slots).toContain(Date.UTC(2026, 0, 15, 14, 45))
  })

  test('a booked appointment hides every slot it overlaps', () => {
    const days = buildBookingDays(MORNINGS, THURSDAY_7AM_EST, [
      { startsAt: Date.UTC(2026, 0, 15, 14, 45), durationMin: 30 },
    ])
    expect(days[0].slots).not.toContain(Date.UTC(2026, 0, 15, 14, 45))
    expect(days[0].slots).toContain(Date.UTC(2026, 0, 15, 14, 0))
    expect(days[0].slots).toContain(Date.UTC(2026, 0, 15, 15, 30))
  })

  test('a value counts as open only when it is on the list', () => {
    const days = buildBookingDays(MORNINGS, THURSDAY_7AM_EST)
    expect(openSlot(days, Date.UTC(2026, 0, 15, 14, 0))).toBe(true)
    expect(openSlot(days, Date.UTC(2026, 0, 15, 14, 30))).toBe(false)
    expect(openSlot(days, Date.UTC(2026, 0, 17, 14, 0))).toBe(false)
  })

  test('a bad day count still produces one day, never an empty page', () => {
    const days = buildBookingDays({ ...MORNINGS, daysAhead: 0 }, THURSDAY_7AM_EST)
    expect(days).toHaveLength(1)
  })

  test('a full day with short slots keeps the evening times', () => {
    const days = buildBookingDays(
      { ...MORNINGS, weekdays: [4], startMin: 6 * 60, endMin: 24 * 60, slotMin: 15, daysAhead: 1 },
      Date.UTC(2026, 0, 15, 10, 0),
    )
    expect(days[0].slots).toHaveLength(72)
    expect(days[0].slots.at(-1)).toBe(Date.UTC(2026, 0, 16, 4, 45))
  })
})

describe('the pipeline move for a booking', () => {
  test('a repeat buyer with no open deal gets a fresh card', () => {
    expect(bookingDealStep(null)).toBe('create')
    expect(bookingDealStep(undefined)).toBe('create')
  })

  test('a new card moves forward and a later one stays put', () => {
    expect(bookingDealStep('new')).toBe('advance')
    expect(bookingDealStep('contacted')).toBe('advance')
    expect(bookingDealStep('appointment')).toBe('keep')
    expect(bookingDealStep('negotiation')).toBe('keep')
  })
})

describe('labels', () => {
  test('times read the way a buyer reads them', () => {
    expect(minuteLabel(9 * 60)).toBe('9:00 AM')
    expect(minuteLabel(12 * 60)).toBe('12:00 PM')
    expect(minuteLabel(18 * 60 + 30)).toBe('6:30 PM')
    expect(minuteLabel(24 * 60)).toBe('Midnight')
  })

  test('a slot carries its weekday and time in the lot zone', () => {
    expect(slotLabel(Date.UTC(2026, 0, 15, 14, 0), 'America/New_York')).toBe('Thu, Jan 15, 9:00 AM')
  })
})
