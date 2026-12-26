import { ArrowRight, Calculator as CalculatorIcon, Check, PhoneMissed, Printer, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { CALCULATOR_DEFAULTS, SELLING_DAYS, calculate, type CalculatorInput } from '../../shared/calculator'

// A public page, outside the sign-in gate. A dealer opens the link, types its
// own numbers and sees what the calls it misses cost. With a widget key in the
// URL, the numbers can also land in the workspace as a lead.

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

const fields: { key: keyof CalculatorInput; label: string; hint: string; suffix?: string; step?: number }[] = [
  { key: 'callsPerDay', label: 'Calls a day', hint: 'Every call that rings the store on a selling day.' },
  { key: 'answeredPct', label: 'Share you answer', hint: 'A rough number is fine.', suffix: '%' },
  { key: 'buyersPct', label: 'Missed calls that are buyers', hint: 'Not every call is a sale. Many are parts, service or hours.', suffix: '%' },
  { key: 'closePct', label: 'Who would have bought', hint: 'Of those buyers, how many close on a normal day.', suffix: '%' },
  { key: 'profitPerSale', label: 'Profit on one sale', hint: 'Front end gross, not the sticker price.', suffix: '$', step: 50 },
  { key: 'recoveryPct', label: 'The receptionist answers', hint: 'Share of the missed calls the agent picks up and handles.', suffix: '%' },
  { key: 'fee', label: 'Your monthly fee', hint: 'What the dealer pays for the receptionist.', suffix: '$', step: 50 },
]

export function ValueCalculator() {
  const [input, setInput] = useState<CalculatorInput>(CALCULATOR_DEFAULTS)
  const result = calculate(input)
  const key = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('key') ?? ''

  function set(field: keyof CalculatorInput, value: string) {
    const next = Number(value)
    setInput((current) => ({ ...current, [field]: Number.isFinite(next) ? next : 0 }))
  }

  return (
    <div className="min-h-full bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center gap-2.5 px-5 sm:px-8">
          <span className="grid size-8 place-items-center rounded-[10px] bg-fg text-white">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 16v-2.5L6 8h12l2 5.5V16" />
              <path d="M4 16h16v2.5h-2.5V16M6.5 16v2.5H4" />
              <circle cx="7.5" cy="13.5" r="1" />
              <circle cx="16.5" cy="13.5" r="1" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Pitlane CRM</span>
          <a href="/" className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-[13px] font-medium transition-colors hover:bg-surface-2">
            Open the desk
            <ArrowRight className="size-3.5" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-10 sm:px-8 sm:py-14">
        <div className="max-w-[620px]">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-semibold text-accent">
            <PhoneMissed className="size-3.5" />
            Missed call calculator
          </p>
          <h1 className="mt-4 text-balance text-[30px] font-semibold leading-[1.15] tracking-[-0.03em] sm:text-[40px]">
            What do the calls you miss cost the lot?
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            A buyer calls at 8pm about the truck in your photos. Nobody answers. That is a sale for another store.
            Put your own numbers in and see what walks away.
          </p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <section className="rounded-card border border-line bg-surface p-5 sm:p-6">
            <h2 className="text-[15px] font-semibold">Your numbers</h2>
            <p className="mt-1 text-[12.5px] text-muted">Every field is editable. Use your best guess.</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <label key={field.key} className="block">
                  <span className="block text-[13px] font-medium">{field.label}</span>
                  <span className="mt-1 block text-[12px] leading-snug text-faint">{field.hint}</span>
                  <span className="mt-2 flex h-10 items-center rounded-control border border-line-strong bg-surface focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15">
                    {field.suffix === '$' && <span className="pl-3 text-[13px] text-faint">$</span>}
                    <input
                      type="number"
                      min={0}
                      step={field.step ?? 1}
                      value={input[field.key]}
                      onChange={(event) => set(field.key, event.target.value)}
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-[14px] tabular-nums outline-none"
                      aria-label={field.label}
                    />
                    {field.suffix === '%' && <span className="pr-3 text-[13px] text-faint">%</span>}
                  </span>
                </label>
              ))}
            </div>

            <p className="mt-5 flex items-start gap-2 rounded-control bg-surface-2 px-3 py-2.5 text-[12px] leading-snug text-muted">
              <CalculatorIcon className="mt-0.5 size-3.5 shrink-0 text-faint" />
              A rough estimate for a {SELLING_DAYS} day month. It is not a promise of income. Use your own numbers
              before you decide anything.
            </p>
          </section>

          <section className="rounded-card bg-fg p-5 text-white sm:p-6 lg:sticky lg:top-6">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/55">Walking away</p>
            <p className="mt-1.5 text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{money(result.lostMonthly)}</p>
            <p className="mt-1 text-[13px] text-white/65">a month, about {money(result.lostYearly)} a year</p>

            <dl className="mt-5 grid gap-2 border-t border-white/15 pt-4 text-[13px]">
              {[
                ['Calls missed', `${result.missedPerMonth} a month`],
                ['Buyers in those calls', `${result.buyersMissed}`],
                ['Sales not won', `${result.salesMissed} a month`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3">
                  <dt className="text-white/65">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 rounded-[14px] bg-white/10 p-4">
              <p className="text-[12px] text-white/65">The receptionist picks up {input.recoveryPct}% of them</p>
              <p className="mt-1 text-[24px] font-semibold tracking-[-0.02em] tabular-nums">{money(result.recovered)}</p>
              <p className="text-[12.5px] text-white/65">back in the month</p>
              <div className="mt-3 flex items-center gap-2 border-t border-white/15 pt-3 text-[13px]">
                <span className="rounded-full bg-white px-2 py-0.5 text-[12px] font-semibold text-fg tabular-nums">
                  {result.roi > 0 ? `${result.roi}x` : '—'}
                </span>
                <span className="text-white/65">return on a {money(input.fee)} fee</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-control border border-white/20 px-3 text-[12.5px] font-medium text-white/85 transition-colors hover:bg-white/10"
            >
              <Printer className="size-3.5" />
              Print these numbers
            </button>
          </section>
        </div>

        <LeadCard lostMonthly={result.lostMonthly} fee={input.fee} widgetKey={key} />

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 text-[12px] text-faint">
          <span>Pitlane CRM. The desk for independent car dealers.</span>
          <a href="/" className="hover:text-fg">
            Sign in
          </a>
        </footer>
      </main>
    </div>
  )
}

function LeadCard({ lostMonthly, fee, widgetKey }: { lostMonthly: number; fee: number; widgetKey: string }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!widgetKey) {
      setError('This link has no workspace key. Open the calculator from the Install tab in Pitlane CRM.')
      setState('error')
      return
    }
    if (!name.trim() || (!phone.trim() && !email.trim())) {
      setError('Add your name and a phone number or email.')
      setState('error')
      return
    }
    setState('sending')
    setError('')
    try {
      const response = await fetch('/api/widget/lead', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          key: widgetKey,
          name,
          phone,
          email,
          lostMonthly,
          fee,
          notes: 'Sent from the missed call calculator.',
        }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'The numbers did not go through.')
      setState('sent')
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : 'Something went wrong.')
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <section className="mt-4 flex flex-wrap items-center gap-3 rounded-card border border-success/30 bg-success-soft p-5">
        <span className="grid size-8 place-items-center rounded-full bg-success text-white">
          <Check className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-success">Your numbers are with the desk.</p>
          <p className="text-[12.5px] text-success/80">A person will call you on {phone || email}.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="mt-4 rounded-card border border-line bg-surface p-5 sm:p-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-end">
        <div>
          <h2 className="text-[15px] font-semibold">Want the desk to call you about these numbers?</h2>
          <p className="mt-1 text-[13px] text-muted">
            Leave a name and a number. We look at your figures and say what an answering receptionist would recover.
          </p>
        </div>
        <form onSubmit={send} className="grid gap-2 sm:grid-cols-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            className="h-10 rounded-control border border-line-strong bg-surface px-3 text-[13.5px] outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/15"
          />
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="Phone"
            aria-label="Phone"
            className="h-10 rounded-control border border-line-strong bg-surface px-3 text-[13.5px] outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/15"
          />
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email (optional)"
            aria-label="Email"
            className="h-10 rounded-control border border-line-strong bg-surface px-3 text-[13.5px] outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/15 sm:col-span-2"
          />
          <div className="flex items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={state === 'sending'}
              className="inline-flex h-10 items-center gap-2 rounded-control bg-fg px-4 text-[13.5px] font-medium text-white transition-opacity disabled:opacity-50"
            >
              <Send className="size-3.5" />
              {state === 'sending' ? 'Sending…' : 'Send my numbers'}
            </button>
            <span className="text-[12px] text-faint">No spam. One call.</span>
          </div>
          {state === 'error' && <p role="alert" className="text-[12.5px] text-danger sm:col-span-2">{error}</p>}
        </form>
      </div>
    </section>
  )
}
