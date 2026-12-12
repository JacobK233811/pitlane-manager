import { Hono } from 'hono'

import {
  clearAttempts,
  checkPassword,
  changePassword,
  createSession,
  createUser,
  deleteSession,
  ensureBootstrap,
  findUserByEmail,
  hasAdmin,
  noteFailedAttempt,
  originAllowed,
  readCookie,
  sessionCookie,
  sessionUser,
  clearedSessionCookie,
  setupNeeded,
  tooManyAttempts,
  authMode,
} from '../auth'
import { ensureSchema } from '../db'
import type { AppContext } from '../env'
import { DEMO_EMAIL, SESSION_COOKIE } from '../../shared/auth'
import { EMAIL_PATTERN, normalizeEmail, passwordProblem } from '../../shared/password'

// Public auth endpoints. They manage their own schema and bootstrap checks so
// they stay reachable before any session exists.
export const authRoutes = new Hono<AppContext>()

authRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  const db = c.env.DB
  if (db) {
    await ensureSchema(db)
    await ensureBootstrap(c.env, db)
  }
  await next()
})

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

function clientKey(c: { req: { header: (name: string) => string | undefined } }, email: string): string {
  const ip = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  return `${ip}|${email}`
}

authRoutes.get('/status', async (c) => {
  const db = c.env.DB
  const mode = authMode(c.env)
  const setup = db ? await setupNeeded(c.env, db) : false
  return c.json({
    mode,
    database: Boolean(db),
    setup,
    signups: c.env.PITLANE_SIGNUPS !== 'closed',
    demo: c.env.DEMO_LOGIN !== 'off',
  })
})

/**
 * First run. Creates the admin account. On a public host this needs
 * PITLANE_SETUP_TOKEN; on localhost it works without extra setup.
 */
authRoutes.post('/setup', async (c) => {
  const db = c.env.DB
  if (!db) return c.json({ error: 'No database is attached yet.' }, 503)
  if (authMode(c.env) !== 'password') return c.json({ error: 'Password login is not enabled.' }, 409)
  if (!originAllowed(c.req.raw)) return c.json({ error: 'Cross-origin request refused.' }, 403)
  if (await hasAdmin(db)) return c.json({ error: 'An admin already exists. Sign in instead.' }, 409)

  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const name = str(body.name, 80) || 'Admin'
  const email = normalizeEmail(str(body.email, 200))
  const password = typeof body.password === 'string' ? body.password : ''
  const token = str(body.token, 200)

  if (c.env.PITLANE_SETUP_TOKEN) {
    if (token !== c.env.PITLANE_SETUP_TOKEN) return c.json({ error: 'The setup token is not correct.' }, 403)
  } else if (!isLocal(c.req.raw)) {
    return c.json({ error: 'Set PITLANE_SETUP_TOKEN on the host, then enter it here.' }, 403)
  }
  if (!EMAIL_PATTERN.test(email)) return c.json({ error: 'Enter a valid email address.' }, 400)
  const problem = passwordProblem(password)
  if (problem) return c.json({ error: problem }, 400)
  if (await findUserByEmail(db, email)) return c.json({ error: 'That email already has an account.' }, 409)

  let userId: string
  try {
    userId = await createUser(db, { email, name, password, role: 'admin', workspace: 'Pitlane admin' })
  } catch (error) {
    // Two setup posts at once: the unique index decides, and the loser gets 409.
    if (await findUserByEmail(db, email)) return c.json({ error: 'That email already has an account.' }, 409)
    throw error
  }
  const session = await createSession(db, userId)
  c.header('Set-Cookie', sessionCookie(session, c.req.raw))
  return c.json({ ok: true, user: { id: userId, email, name, role: 'admin' } })
})

authRoutes.post('/login', async (c) => {
  const db = c.env.DB
  if (!db) return c.json({ error: 'No database is attached yet.' }, 503)
  if (authMode(c.env) !== 'password') return c.json({ error: 'Password login is not enabled.' }, 409)
  if (!originAllowed(c.req.raw)) return c.json({ error: 'Cross-origin request refused.' }, 403)

  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const email = normalizeEmail(str(body.email, 200))
  const password = typeof body.password === 'string' ? body.password : ''
  if (!email || !password) return c.json({ error: 'Enter your email and password.' }, 400)

  const key = clientKey(c, email)
  if (tooManyAttempts(key)) return c.json({ error: 'Too many tries. Wait 10 minutes and try again.' }, 429)

  const user = await checkPassword(db, email, password)
  if (!user) {
    noteFailedAttempt(key)
    return c.json({ error: 'That email and password do not match.' }, 401)
  }
  clearAttempts(key)
  const session = await createSession(db, user.id)
  c.header('Set-Cookie', sessionCookie(session, c.req.raw))
  return c.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role } })
})

authRoutes.post('/signup', async (c) => {
  const db = c.env.DB
  if (!db) return c.json({ error: 'No database is attached yet.' }, 503)
  if (authMode(c.env) !== 'password') return c.json({ error: 'Password login is not enabled.' }, 409)
  if (c.env.PITLANE_SIGNUPS === 'closed') return c.json({ error: 'Sign-ups are closed.' }, 403)
  if (!originAllowed(c.req.raw)) return c.json({ error: 'Cross-origin request refused.' }, 403)

  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const name = str(body.name, 80)
  const dealership = str(body.dealership, 60)
  const email = normalizeEmail(str(body.email, 200))
  const password = typeof body.password === 'string' ? body.password : ''

  if (!name) return c.json({ error: 'Enter your name.' }, 400)
  if (!EMAIL_PATTERN.test(email)) return c.json({ error: 'Enter a valid email address.' }, 400)
  const problem = passwordProblem(password)
  if (problem) return c.json({ error: problem }, 400)
  if (await findUserByEmail(db, email)) return c.json({ error: 'That email already has an account. Sign in instead.' }, 409)

  const workspace = dealership || `${name}'s dealership`
  let userId: string
  try {
    userId = await createUser(db, { email, name, password, role: 'owner', workspace })
  } catch (error) {
    // The unique index on users.email is the real guard against two sign-ups
    // with one address arriving together.
    if (await findUserByEmail(db, email)) return c.json({ error: 'That email already has an account. Sign in instead.' }, 409)
    throw error
  }
  const session = await createSession(db, userId)
  c.header('Set-Cookie', sessionCookie(session, c.req.raw))
  return c.json({ ok: true, user: { id: userId, email, name, role: 'owner' } })
})

/** One click into the shared demo workspace. */
authRoutes.post('/demo', async (c) => {
  const db = c.env.DB
  if (!db) return c.json({ error: 'No database is attached yet.' }, 503)
  if (authMode(c.env) !== 'password' || c.env.DEMO_LOGIN === 'off') return c.json({ error: 'The demo is not available.' }, 403)
  if (!originAllowed(c.req.raw)) return c.json({ error: 'Cross-origin request refused.' }, 403)
  const demo = await findUserByEmail(db, DEMO_EMAIL)
  if (!demo) return c.json({ error: 'The demo account is not seeded.' }, 404)
  if (demo.disabled_at !== null) return c.json({ error: 'The demo is disabled.' }, 403)
  const session = await createSession(db, demo.id)
  c.header('Set-Cookie', sessionCookie(session, c.req.raw))
  return c.json({ ok: true })
})

/** Changes your own password. Every other session for the account is signed out. */
authRoutes.post('/password', async (c) => {
  const db = c.env.DB
  if (!db) return c.json({ error: 'No database is attached yet.' }, 503)
  if (authMode(c.env) !== 'password') return c.json({ error: 'Password login is not enabled.' }, 409)
  if (!originAllowed(c.req.raw)) return c.json({ error: 'Cross-origin request refused.' }, 403)

  const token = readCookie(c.req.raw.headers.get('cookie'), SESSION_COOKIE) ?? ''
  const me = token ? await sessionUser(db, token) : null
  if (!me) return c.json({ error: 'Sign in required.' }, 401)

  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const current = typeof body.current === 'string' ? body.current : ''
  const next = typeof body.password === 'string' ? body.password : ''
  const problem = passwordProblem(next)
  if (problem) return c.json({ error: problem }, 400)

  const result = await changePassword(db, me.sub, current, next, token)
  if (result === 'wrong') return c.json({ error: 'The current password is not correct.' }, 400)
  if (result === 'no-user') return c.json({ error: 'Sign in required.' }, 401)
  return c.json({ ok: true })
})

authRoutes.post('/logout', async (c) => {
  const db = c.env.DB
  const token = readCookie(c.req.raw.headers.get('cookie'), SESSION_COOKIE)
  if (db && token) await deleteSession(db, token)
  c.header('Set-Cookie', clearedSessionCookie(c.req.raw))
  return c.json({ ok: true })
})

function isLocal(request: Request): boolean {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (!host) return false
  const hostname = host.split(':')[0].toLowerCase()
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1'
}
