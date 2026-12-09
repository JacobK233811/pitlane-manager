// Loan math for auction purchases. Money is in dollars; each schedule row is
// rounded to cents and the last row clears the balance.

export interface LoanInput {
  principal: number
  annualRate: number
  months: number
  startDate: string
}

export interface ScheduleRow {
  index: number
  dueDate: string
  payment: number
  interest: number
  principal: number
  balance: number
}

export interface Amortization {
  payment: number
  rows: ScheduleRow[]
  totalInterest: number
  totalPaid: number
  payoffDate: string
}

const cents = (value: number) => Math.round(value * 100) / 100

/** Fixed monthly payment for a loan. Returns dollars, rounded to cents. */
export function monthlyPayment(principal: number, annualRate: number, months: number): number {
  const amount = Math.max(0, principal)
  const term = Math.max(1, Math.round(months))
  if (amount <= 0) return 0
  const rate = Math.max(0, annualRate) / 1200
  if (rate === 0) return cents(amount / term)
  const factor = Math.pow(1 + rate, term)
  return cents((amount * rate * factor) / (factor - 1))
}

/** Adds months to a yyyy-mm-dd date, keeping the day where the month allows. */
export function addMonths(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m) return iso
  const anchor = new Date(Date.UTC(y, m - 1 + delta, 1))
  const lastDay = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate()
  anchor.setUTCDate(Math.min(d || 1, lastDay))
  return anchor.toISOString().slice(0, 10)
}

export function amortization({ principal, annualRate, months, startDate }: LoanInput): Amortization {
  const term = Math.max(1, Math.round(months))
  const payment = monthlyPayment(principal, annualRate, term)
  const rate = Math.max(0, annualRate) / 1200
  const rows: ScheduleRow[] = []
  let balance = Math.max(0, cents(principal))
  let totalInterest = 0
  let totalPaid = 0

  for (let index = 1; index <= term; index++) {
    const interest = cents(balance * rate)
    const due = balance + interest
    const pay = index === term ? cents(due) : Math.min(payment, cents(due))
    const principalPart = cents(pay - interest)
    balance = cents(Math.max(0, balance - principalPart))
    totalInterest = cents(totalInterest + interest)
    totalPaid = cents(totalPaid + pay)
    rows.push({
      index,
      dueDate: addMonths(startDate, index - 1),
      payment: pay,
      interest,
      principal: principalPart,
      balance,
    })
    if (balance <= 0) break
  }

  return {
    payment,
    rows,
    totalInterest,
    totalPaid,
    payoffDate: rows.length ? rows[rows.length - 1].dueDate : startDate,
  }
}

/** Rows whose due date has arrived, by yyyy-mm-dd comparison. */
export function paymentsDue(rows: ScheduleRow[], todayIso: string): number {
  return rows.filter((row) => row.dueDate <= todayIso).length
}

export const centsOf = (value: number) => Math.round(value * 100)
