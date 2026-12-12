import { describe, expect, test } from 'bun:test'

import { CALCULATOR_DEFAULTS, SELLING_DAYS, calculate } from '../src/shared/calculator'

describe('missed call calculator', () => {
  test('counts the missed calls and the money they carry', () => {
    // 10 calls, 45% answered: 5.5 missed a day, 121 in a 22 day month.
    const result = calculate({ ...CALCULATOR_DEFAULTS, recoveryPct: 50 })
    expect(result.missedPerDay).toBe(5.5)
    expect(result.missedPerMonth).toBe(Math.round(5.5 * SELLING_DAYS))
    expect(result.buyersMissed).toBe(Math.round(121 * 0.25))
    expect(result.salesMissed).toBe(6.1)
    expect(result.lostMonthly).toBe(Math.round(6.05 * 1500))
    expect(result.lostYearly).toBe(result.lostMonthly * 12)
    expect(result.recovered).toBe(Math.round(result.lostMonthly * 0.5))
  })

  test('the return is the recovered money over the fee', () => {
    const result = calculate({ ...CALCULATOR_DEFAULTS, fee: 500 })
    expect(result.roi).toBe(Math.round((result.recovered / 500) * 10) / 10)
    expect(result.net).toBe(result.recovered - 500)
  })

  test('an answered phone loses nothing', () => {
    const result = calculate({ ...CALCULATOR_DEFAULTS, answeredPct: 100 })
    expect(result.lostMonthly).toBe(0)
    expect(result.recovered).toBe(0)
  })

  test('wild input cannot produce a negative or endless number', () => {
    const result = calculate({
      callsPerDay: -50,
      answeredPct: 400,
      buyersPct: 400,
      closePct: -20,
      profitPerSale: Number.NaN,
      recoveryPct: 900,
      fee: 0,
    })
    expect(result.lostMonthly).toBe(0)
    expect(result.roi).toBe(0)
  })
})
