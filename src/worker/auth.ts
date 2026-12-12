import { createFreebuffAuth, isSameOriginRequest } from '@freebuff/auth'
import type { FreebuffAuth } from '@freebuff/auth'
import type { Context, MiddlewareHandler } from 'hono'

import { DEMO_EMAIL, DEMO_NAME, DEMO_PASSWORD, SESSION_COOKIE, SESSION_DAYS } from '../shared/auth'
import type { AuthMode, UserRole } from '../shared/auth'
import { hashPassword, normalizeEmail, verifyPassword } from '../shared/password'
import { now } from './db'
import type { AppContext, AppUser, Env } from './env'

const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Two ways in. Freebuff sign-in stays for the Freebuff Sites deploy; the
 * built-in email and password login is the default everywhere else, and
 * AUTH_MODE=password forces it even when a Freebuff client is configured.
 */
export function authMode(env: Env): AuthMode {
  if (env.AUTH_MODE === 'freebuff') return 'freebuff'
  if (env.AUTH_MODE === 'password') return 'password'
  return env.FREEBUFF_CLIENT_ID && env.APP_ORIGIN ? 'freebuff' : 'password'
}

let cached: { key: string; auth: FreebuffAuth } | undefined

/** One auth instance per isolate; recreated only if the config changes. */
export function getAuth(env: Env): FreebuffAuth | null {
  if (authMode(env) !== 'freebuff' || !env.FREEBUFF_CLIENT_ID || !env.APP_ORIGIN) return null
  const baseUrl = env.APP_ORIGIN
  const key = `${env.FREEBUFF_CLIENT_ID}|${env.FREEBUFF_ISSUER ?? ''}|${baseUrl}`
  if (cached?.key !== key) {
    cached = {
      key,
      auth: createFreebuffAuth({
        clientId: env.FREEBUFF_CLIENT_ID,
        issuer: env.FREEBUFF_ISSUER || undefined,
        baseUrl,
        allowInsecureLocalhost: new URL(baseUrl).protocol === 'http:' && LOOPBACK.has(new URL(baseUrl).hostname),
      }),
    }
  }
  return cached.auth
}

export function appOrigin(env: Env, request: Request): string | null {
  if (authMode(env) === 'freebuff') return env.APP_ORIGIN || null
  return new URL(request.url).origin
}

// Cookies

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim())
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

function isSecure(request: Request): boolean {
  return new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
}

export function sessionCookie(token: string, request: Request): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 24 * 60 * 60}${isSecure(request) ? '; Secure' : ''}`
}

export function clearedSessionCookie(request: Request): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecure(request) ? '; Secure' : ''}`
}

/**
 * Mutations from our own pages carry an Origin header. A browser on another
 * site sends a different one, so a cross-site form cannot create a session or
 * change a user. Requests without Origin (curl, a health check) pass.
 */
export function originAllowed(request: Request): boolean {
  const origin = request.headers.get('origin')
  // No Origin header: curl, a health check, a same-origin GET. Nothing to compare.
  if (origin === null) return true
  // "null" is what a sandboxed page or a cross-site form sends. Refuse it.
  if (origin === '' || origin === 'null') return false
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

// Sessions

function hex(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

function randomToken(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)))
}

async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return hex(new Uint8Array(digest))
}

type UserRow = {
  id: string
  email: string
  name: string
  role: string
  disabled_at: number | null
}

export async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomToken()
  const t = now()
  await db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).bind(t).run()
  await db
    .prepare(`INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(await tokenHash(token), userId, t, t + SESSION_MS)
    .run()
  return token
}

export async function deleteSession(db: D1Database, token: string): Promise<void> {
  if (!token) return
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(await tokenHash(token)).run()
}

export async function deleteUserSessions(db: D1Database, userId: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId).run()
}

export async function sessionUser(db: D1Database, token: string): Promise<AppUser | null> {
  if (!token) return null
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.disabled_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(await tokenHash(token), now())
    .first<UserRow>()
  if (!row || row.disabled_at !== null) return null
  return { sub: row.id, name: row.name, email: row.email, email_verified: true, role: row.role as UserRole }
}

export async function currentUser(env: Env, request: Request, db?: D1Database): Promise<AppUser | null> {
  if (authMode(env) === 'freebuff') {
    const auth = getAuth(env)
    const user = auth ? await auth.getUser(request) : null
    if (!user) return null
    const adminEmails = (env.PITLANE_ADMIN_EMAIL ?? '')
      .split(',')
      .map((value) => normalizeEmail(value))
      .filter(Boolean)
    return { ...user, role: user.email && adminEmails.includes(normalizeEmail(user.email)) ? 'admin' : 'owner' }
  }
  if (!db) return null
  return sessionUser(db, readCookie(request.headers.get('cookie'), SESSION_COOKIE) ?? '')
}

/** Requires a signed-in user and, for mutations, a same-origin request. */
export const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  const request = c.req.raw
  const origin = appOrigin(c.env, request)
  if (request.method !== 'GET' && request.method !== 'HEAD' && (!origin || !isSameOriginRequest(request, origin))) {
    return c.json({ error: 'Cross-origin request refused.' }, 403)
  }
  const user = await currentUser(c.env, request, c.get('db'))
  if (!user) return c.json({ error: 'Sign in required.' }, 401)
  c.set('user', user)
  await next()
}

export const requireAdmin: MiddlewareHandler<AppContext> = async (c, next) => {
  if (c.get('user').role !== 'admin') return c.json({ error: 'Admin access required.' }, 403)
  await next()
}

// Users and first-run setup

export type NewUser = {
  id?: string
  email: string
  name: string
  password: string
  role: UserRole
  workspace?: string
  seed?: boolean
}

export async function findUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db
    .prepare(`SELECT id, email, name, role, disabled_at FROM users WHERE email = ?`)
    .bind(normalizeEmail(email))
    .first<UserRow>()
}

export async function createUser(db: D1Database, input: NewUser): Promise<string> {
  const userId = input.id ?? `u_${crypto.randomUUID().replace(/-/g, '')}`
  const t = now()
  const name = input.name.trim().slice(0, 80) || 'Dealer'
  await db
    .prepare(`INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(userId, normalizeEmail(input.email), name, await hashPassword(input.password), input.role, t)
    .run()
  // A new customer starts with an empty desk. The demo starts with sample data;
  // ensureWorkspace seeds it on the first open because seeded_at is null.
  await db
    .prepare(`INSERT INTO workspaces (owner_sub, name, seeded_at, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (owner_sub) DO NOTHING`)
    .bind(userId, (input.workspace || `${name}'s dealership`).slice(0, 60), input.seed ? null : t, t)
    .run()
  return userId
}

export async function checkPassword(db: D1Database, email: string, password: string): Promise<UserRow | null> {
  const row = await db
    .prepare(`SELECT id, email, name, role, disabled_at, password_hash FROM users WHERE email = ?`)
    .bind(normalizeEmail(email))
    .first<UserRow & { password_hash: string }>()
  if (!row || row.disabled_at !== null) return null
  if (!(await verifyPassword(password, row.password_hash))) return null
  return row
}

/**
 * Changes one account's password. The caller keeps its own session; every
 * other session for the user is deleted, so a stolen cookie stops working.
 */
export async function changePassword(
  db: D1Database,
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepToken: string,
): Promise<'ok' | 'wrong' | 'no-user'> {
  const row = await db.prepare(`SELECT password_hash FROM users WHERE id = ?`).bind(userId).first<{ password_hash: string }>()
  if (!row) return 'no-user'
  if (!(await verifyPassword(currentPassword, row.password_hash))) return 'wrong'
  await db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).bind(await hashPassword(newPassword), userId).run()
  await db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`).bind(userId, await tokenHash(keepToken)).run()
  return 'ok'
}

export async function hasAdmin(db: D1Database): Promise<boolean> {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND disabled_at IS NULL`).first<{ n: number }>()
  return Number(row?.n ?? 0) > 0
}

export async function setupNeeded(env: Env, db: D1Database): Promise<boolean> {
  if (authMode(env) !== 'password') return false
  return !(await hasAdmin(db))
}

/**
 * Creates the demo login (unless DEMO_LOGIN=off) and the first admin from
 * PITLANE_ADMIN_EMAIL and PITLANE_ADMIN_PASSWORD. Both are idempotent and run
 * before the auth routes handle a request, so a fresh database is usable.
 */
export async function ensureBootstrap(env: Env, db: D1Database): Promise<void> {
  if (env.DEMO_LOGIN !== 'off') {
    const demo = await findUserByEmail(db, DEMO_EMAIL)
    if (!demo) {
      await createUser(db, {
        id: 'demo-user',
        email: DEMO_EMAIL,
        name: DEMO_NAME,
        password: DEMO_PASSWORD,
        role: 'demo',
        workspace: 'Pitlane Motors (demo)',
        seed: true,
      })
    }
  }
  const email = normalizeEmail(env.PITLANE_ADMIN_EMAIL ?? '')
  const password = env.PITLANE_ADMIN_PASSWORD ?? ''
  if (email && password && !(await findUserByEmail(db, email))) {
    await createUser(db, { email, name: 'Admin', password, role: 'admin', workspace: 'Pitlane admin' })
  }
}

// A small in-memory brake on password guessing. Each isolate keeps its own
// count, so it slows an attacker down rather than stopping a botnet.
const attempts = new Map<string, { count: number; resetAt: number }>()
const LIMIT = 8
const WINDOW_MS = 10 * 60 * 1000

export function tooManyAttempts(key: string): boolean {
  const entry = attempts.get(key)
  if (!entry || entry.resetAt <= Date.now()) return false
  return entry.count >= LIMIT
}

export function noteFailedAttempt(key: string): void {
  const entry = attempts.get(key)
  const t = Date.now()
  if (!entry || entry.resetAt <= t) attempts.set(key, { count: 1, resetAt: t + WINDOW_MS })
  else entry.count += 1
}

export function clearAttempts(key: string): void {
  attempts.delete(key)
}

export function privateJson<T>(c: Context<AppContext>, body: T, status = 200) {
  c.header('Cache-Control', 'private, no-store')
  return c.json(body as never, status as never)
}
