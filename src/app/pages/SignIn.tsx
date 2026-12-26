import { motion } from 'motion/react'
import { ArrowRight, Database, KeyRound, ShieldCheck, Sparkles } from 'lucide-react'
import { useState, type ComponentPropsWithoutRef, type FormEvent } from 'react'

import { Button, Field, Input, useFieldId } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { nextTabIndex } from '../lib/keyboard'
import { DEMO_EMAIL, DEMO_PASSWORD, type AuthStatus } from '../../shared/auth'

type Mode = 'signin' | 'signup'

// Field passes an id down. Use it, so the label names the input and the
// browser links the two.
function FieldInput(props: ComponentPropsWithoutRef<typeof Input>) {
  const id = useFieldId()
  return <Input id={id} {...props} />
}

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The server did not answer. Try again.'
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-[10px] bg-fg text-white">
        <svg viewBox="0 0 24 24" className="size-4.5" fill="currentColor" aria-hidden>
          <circle cx="9" cy="9" r="3.2" />
          <path d="M3.5 19c.8-3.6 3.2-5.5 5.5-5.5s4.7 1.9 5.5 5.5z" />
          <circle cx="17" cy="8" r="2.2" />
          <path d="M14 14.5c.5-2 1.8-3 3-3s2.5 1 3 3z" />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-tight">Pitlane CRM</span>
    </div>
  )
}

/** Sign in, create an account, or open the seeded demo. */
export function SignIn({ status }: { status: AuthStatus }) {
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [dealership, setDealership] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const signupOpen = status.signups && status.mode === 'password'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy('form')
    setError(null)
    try {
      if (mode === 'signin') await api('/auth/login', { method: 'POST', json: { email, password } })
      else await api('/auth/signup', { method: 'POST', json: { name, dealership, email, password } })
      // A full load drops every cached query from the signed-out state.
      window.location.assign('/')
    } catch (err) {
      setError(message(err))
      setBusy(null)
    }
  }

  async function openDemo() {
    setBusy('demo')
    setError(null)
    try {
      await api('/auth/demo', { method: 'POST' })
      window.location.assign('/')
    } catch (err) {
      setError(message(err))
      setBusy(null)
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="flex flex-col justify-between p-8 sm:p-12">
        <Brand />

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="mx-auto w-full max-w-sm">
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.025em]">{mode === 'signin' ? 'Sign in to your desk' : 'Open your dealership'}</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            {mode === 'signin' ? 'Leads, inventory, auction buys and vendor work in one place.' : 'One account for your store. You can load sample data at any time.'}
          </p>

          {signupOpen && (
            <div className="mt-6 flex rounded-control bg-surface-2 p-1" role="tablist" aria-label="Sign in or create an account">
              {(['signin', 'signup'] as const).map((key, index) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={mode === key}
                  aria-controls="signin-panel"
                  tabIndex={mode === key ? 0 : -1}
                  onClick={() => {
                    setMode(key)
                    setError(null)
                  }}
                  onKeyDown={(e) => {
                    const next = nextTabIndex(e.key, index, 2)
                    if (next === null) return
                    e.preventDefault()
                    setMode(next === 0 ? 'signin' : 'signup')
                    setError(null)
                    const tabs = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')
                    tabs?.[next]?.focus()
                  }}
                  className={
                    mode === key
                      ? 'h-8 flex-1 rounded-[8px] bg-surface text-[13px] font-medium shadow-card'
                      : 'h-8 flex-1 rounded-[8px] text-[13px] font-medium text-muted hover:text-fg'
                  }
                >
                  {key === 'signin' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>
          )}

          <form id="signin-panel" onSubmit={submit} className="mt-5 flex flex-col gap-3.5">
            {mode === 'signup' && (
              <>
                <Field label="Your name">
                  <FieldInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
                </Field>
                <Field label="Dealership" hint="Shown across your workspace. You can change it later.">
                  <FieldInput value={dealership} onChange={(e) => setDealership(e.target.value)} maxLength={60} placeholder="Northgate Auto" />
                </Field>
              </>
            )}
            <Field label="Email">
              <FieldInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </Field>
            <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
              <FieldInput
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'signup' ? 8 : undefined}
              />
            </Field>

            {error && (
              <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-[13px] text-danger">
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" className="mt-1 h-10 w-full" loading={busy === 'form'} disabled={busy !== null}>
              {mode === 'signin' ? 'Sign in' : 'Create account'}
              <ArrowRight />
            </Button>
          </form>

          {status.mode === 'password' && status.demo && (
            <div className="mt-6 rounded-card border border-line bg-surface-2/60 p-4">
              <div className="flex items-center gap-2 text-[13px] font-medium">
                <Sparkles className="size-4 text-accent" />
                Test login
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                Open a sample dealership with {DEMO_EMAIL} / {DEMO_PASSWORD}. Opens in one click.
              </p>
              <Button className="mt-3 w-full" onClick={openDemo} loading={busy === 'demo'} disabled={busy !== null}>
                <KeyRound />
                Open the demo workspace
              </Button>
            </div>
          )}

          <p className="mt-5 text-[12px] leading-relaxed text-faint">
            {status.mode === 'freebuff'
              ? 'This host uses Sign in with Freebuff.'
              : 'Only signed-in accounts can read or change data. Admin accounts also manage users and the demo.'}
          </p>
        </motion.div>

        <p className="text-[12.5px] text-faint">© {new Date().getFullYear()} Pitlane CRM</p>
      </div>

      <div className="relative hidden overflow-hidden border-l border-line bg-bg lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_30%,rgb(90_85_222/0.12),transparent),radial-gradient(40%_40%_at_20%_80%,rgb(29_154_102/0.1),transparent)]" />
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }} className="absolute left-16 right-16 top-1/2 -translate-y-1/2">
          <p className="max-w-md text-[26px] font-semibold leading-[1.2] tracking-[-0.02em]">The whole lot on one desk.</p>
          <ul className="mt-6 flex max-w-md flex-col gap-3">
            {[
              ['Leads first', 'Every text, email and walk-in in one thread list.'],
              ['Cars and money', 'Inventory, auction buys and the floorplan loan on each unit.'],
              ['Vendors too', 'Tires, glass and detail booked from the same screen.'],
            ].map(([title, body]) => (
              <li key={title} className="rounded-card bg-surface p-4 shadow-card">
                <p className="text-[13.5px] font-medium">{title}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </div>
  )
}

/** First run: there is no admin yet, so this page creates one. */
export function Setup() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/auth/setup', { method: 'POST', json: { name, email, password, token } })
      window.location.assign('/')
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-full place-items-center p-6">
      <div className="w-full max-w-md">
        <Brand />
        <div className="mt-8 rounded-dialog bg-surface p-6 shadow-card">
          <div className="flex items-center gap-2 text-[13px] font-medium text-accent">
            <ShieldCheck className="size-4" />
            First run
          </div>
          <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">Create the admin account</h1>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
            This account runs the host: it can create customers, reset the demo and delete accounts.
          </p>

          <form onSubmit={submit} className="mt-5 flex flex-col gap-3.5">
            <Field label="Name">
              <FieldInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
            </Field>
            <Field label="Email">
              <FieldInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </Field>
            <Field label="Password" hint="At least 8 characters.">
              <FieldInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} />
            </Field>
            <Field label="Setup token" hint="Only needed on a public host. It is the PITLANE_SETUP_TOKEN value.">
              <FieldInput value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
            </Field>

            {error && (
              <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-[13px] text-danger">
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" className="mt-1 h-10 w-full" loading={busy}>
              Create admin and sign in
              <ArrowRight />
            </Button>
          </form>
        </div>
        <p className="mt-4 text-[12px] leading-relaxed text-faint">
          On your own computer this form works as is. On a public host, set PITLANE_SETUP_TOKEN before you open it.
        </p>
      </div>
    </div>
  )
}

export function SetupNeeded({ message }: { message: string }) {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-md text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-card bg-surface-2 text-muted">
          <Database className="size-5" />
        </div>
        <h1 className="mt-4 text-[20px] font-semibold tracking-tight">The database is not ready</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">{message}</p>
        <p className="mt-4 text-[13px] text-faint">Check the database connection and the environment variables on this host, then reload.</p>
      </div>
    </div>
  )
}
