// The missed call calculator. A dealer enters its own numbers and sees what the
// calls it does not answer cost. Every figure below is an estimate; the page
// says so, and nothing here is stored until the dealer sends it.

export interface CalculatorInput {
  /** Calls the store gets on a selling day, answered or not. */
  callsPerDay: number
  /** Share of those calls a person answers, 0-100. */
  answeredPct: number
  /** Share of the missed calls that are people ready to buy, 0-100. */
  buyersPct: number
  /** Share of those buyers who would have bought, 0-100. */
  closePct: number
  /** Average profit on one sale, in dollars. */
  profitPerSale: number
  /** Share of the missed calls the agent picks up and handles, 0-100. */
  recoveryPct: number
  /** What the dealer pays for the service each month. */
  fee: number
}

export const CALCULATOR_DEFAULTS: CalculatorInput = {
  callsPerDay: 10,
  answeredPct: 45,
  buyersPct: 25,
  closePct: 20,
  profitPerSale: 1500,
  recoveryPct: 50,
  fee: 497,
}

/** Days in a month the phone line is staffed. */
export const SELLING_DAYS = 22

export interface CalculatorResult {
  missedPerDay: number
  missedPerMonth: number
  buyersMissed: number
  salesMissed: number
  lostMonthly: number
  lostYearly: number
  recovered: number
  net: number
  roi: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0))
const pct = (value: number) => clamp(value, 0, 100) / 100

export function calculate(input: CalculatorInput): CalculatorResult {
  const callsPerDay = clamp(input.callsPerDay, 0, 1000)
  const profitPerSale = clamp(input.profitPerSale, 0, 1_000_000)
  const fee = clamp(input.fee, 0, 1_000_000)

  const missedPerDay = callsPerDay * (1 - pct(input.answeredPct))
  const missedPerMonth = missedPerDay * SELLING_DAYS
  const buyersMissed = missedPerMonth * pct(input.buyersPct)
  const salesMissed = buyersMissed * pct(input.closePct)
  const lostMonthly = Math.round(salesMissed * profitPerSale)
  const recovered = Math.round(lostMonthly * pct(input.recoveryPct))

  return {
    missedPerDay: Math.round(missedPerDay * 10) / 10,
    missedPerMonth: Math.round(missedPerMonth),
    buyersMissed: Math.round(buyersMissed),
    salesMissed: Math.round(salesMissed * 10) / 10,
    lostMonthly,
    lostYearly: lostMonthly * 12,
    recovered,
    net: recovered - Math.round(fee),
    roi: fee > 0 ? Math.round((recovered / fee) * 10) / 10 : 0,
  }
}
