import { Hono } from 'hono'

import { privateJson } from '../auth'
import { AUCTION_SELECT, id, mapAuctionPurchase, now } from '../db'
import type { AppContext } from '../env'

// Auction purchases. A dealer buys cars at auction; some are financed with a
// floorplan loan. The amortization schedule is derived from the terms.

export const auctions = new Hono<AppContext>()

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const nullable = (value: unknown, max = 200) => {
  const clean = str(value, max)
  return clean || null
}
const int = (value: unknown, fallback = 0) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? n : fallback
}
const num = (value: unknown, fallback = 0) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}
const isoDate = (value: unknown, fallback: string | null = null) => {
  const clean = str(value, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : fallback
}

type PurchaseInput = {
  vehicleId?: string | null
  title?: string
  auction?: string | null
  lotNo?: string | null
  purchaseDate?: string
  price?: number | string
  fees?: number | string
  downPayment?: number | string
  financed?: boolean
  lender?: string | null
  annualRate?: number | string
  termMonths?: number | string
  startDate?: string | null
}

const today = () => new Date().toISOString().slice(0, 10)

function cleaned(input: PurchaseInput, existing?: Record<string, unknown>) {
  const vehicleId = input.vehicleId === undefined ? ((existing?.vehicle_id as string | null) ?? null) : nullable(input.vehicleId)
  const title = input.title === undefined ? ((existing?.title as string) ?? '') : str(input.title, 120)
  const purchaseDate = isoDate(input.purchaseDate, (existing?.purchase_date as string) ?? today()) ?? today()
  const price = Math.max(0, int(input.price === undefined ? (existing?.price as number) ?? 0 : input.price))
  const fees = Math.max(0, int(input.fees === undefined ? (existing?.fees as number) ?? 0 : input.fees))
  const downPaymentInput = input.downPayment === undefined ? ((existing?.down_payment as number) ?? 0) : input.downPayment
  const downPayment = Math.min(price + fees, Math.max(0, int(downPaymentInput)))
  const financed = input.financed === undefined ? Number(existing?.financed ?? 0) === 1 : input.financed
  const annualRate = Math.min(40, Math.max(0, num(input.annualRate === undefined ? (existing?.annual_rate as number) ?? 0 : input.annualRate)))
  const termMonths = Math.min(120, Math.max(0, int(input.termMonths === undefined ? (existing?.term_months as number) ?? 0 : input.termMonths)))
  const startDate = isoDate(input.startDate, (existing?.start_date as string | null) ?? null)
  return {
    vehicleId,
    title,
    auction: input.auction === undefined ? ((existing?.auction as string | null) ?? null) : nullable(input.auction, 80),
    lotNo: input.lotNo === undefined ? ((existing?.lot_no as string | null) ?? null) : nullable(input.lotNo, 40),
    purchaseDate,
    price,
    fees,
    downPayment,
    financed,
    lender: input.lender === undefined ? ((existing?.lender as string | null) ?? null) : nullable(input.lender, 80),
    annualRate: financed ? annualRate : 0,
    termMonths: financed ? termMonths : 0,
    startDate: financed ? startDate : null,
  }
}

auctions.get('/auction-purchases', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const financed = c.req.query('financed')
  const where = ['ap.owner_sub = ?']
  const binds: unknown[] = [owner]
  if (financed === '1') where.push('ap.financed = 1')
  if (financed === '0') where.push('ap.financed = 0')
  const rows = await db
    .prepare(`${AUCTION_SELECT} WHERE ${where.join(' AND ')} ORDER BY ap.purchase_date DESC, ap.created_at DESC LIMIT 200`)
    .bind(...binds)
    .all()
  const items = (rows.results as Record<string, unknown>[]).map(mapAuctionPurchase)
  return privateJson(c, { items })
})

auctions.post('/auction-purchases', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<PurchaseInput>()
  const body = cleaned(input)
  if (!body.title) return c.json({ error: 'Add the vehicle or a title.' }, 400)
  if (body.financed && (body.annualRate < 0 || body.termMonths < 6)) return c.json({ error: 'Add a term of at least 6 months.' }, 400)
  if (body.financed && !body.startDate) return c.json({ error: 'Choose the first payment date.' }, 400)
  const purchaseId = id()
  const t = now()
  await db
    .prepare(
      `INSERT INTO auction_purchases (id, owner_sub, vehicle_id, title, auction, lot_no, purchase_date, price, fees, down_payment, financed, lender, annual_rate, term_months, start_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      purchaseId,
      owner,
      body.vehicleId,
      body.title,
      body.auction,
      body.lotNo,
      body.purchaseDate,
      body.price,
      body.fees,
      body.downPayment,
      body.financed ? 1 : 0,
      body.financed ? body.lender : null,
      body.annualRate,
      body.termMonths,
      body.startDate,
      t,
      t,
    )
    .run()
  const row = await db.prepare(`${AUCTION_SELECT} WHERE ap.owner_sub = ? AND ap.id = ?`).bind(owner, purchaseId).first()
  return privateJson(c, { purchase: mapAuctionPurchase(row as Record<string, unknown>) }, 201)
})

auctions.patch('/auction-purchases/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const purchaseId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM auction_purchases WHERE owner_sub = ? AND id = ?`).bind(owner, purchaseId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Purchase not found.' }, 404)
  const input = await c.req.json<PurchaseInput>()
  const body = cleaned(input, existing)
  if (!body.title) return c.json({ error: 'Add the vehicle or a title.' }, 400)
  if (body.financed && body.termMonths < 6) return c.json({ error: 'Add a term of at least 6 months.' }, 400)
  if (body.financed && !body.startDate) return c.json({ error: 'Choose the first payment date.' }, 400)
  await db
    .prepare(
      `UPDATE auction_purchases SET vehicle_id = ?, title = ?, auction = ?, lot_no = ?, purchase_date = ?, price = ?, fees = ?, down_payment = ?, financed = ?, lender = ?, annual_rate = ?, term_months = ?, start_date = ?, updated_at = ?
       WHERE owner_sub = ? AND id = ?`,
    )
    .bind(
      body.vehicleId,
      body.title,
      body.auction,
      body.lotNo,
      body.purchaseDate,
      body.price,
      body.fees,
      body.downPayment,
      body.financed ? 1 : 0,
      body.financed ? body.lender : null,
      body.annualRate,
      body.termMonths,
      body.startDate,
      now(),
      owner,
      purchaseId,
    )
    .run()
  const row = await db.prepare(`${AUCTION_SELECT} WHERE ap.owner_sub = ? AND ap.id = ?`).bind(owner, purchaseId).first()
  return privateJson(c, { purchase: mapAuctionPurchase(row as Record<string, unknown>) })
})

auctions.delete('/auction-purchases/:id', async (c) => {
  await c.get('db').prepare(`DELETE FROM auction_purchases WHERE owner_sub = ? AND id = ?`).bind(c.get('user').sub, c.req.param('id')).run()
  return privateJson(c, { ok: true })
})
