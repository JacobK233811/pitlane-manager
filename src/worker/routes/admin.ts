import { Hono } from 'hono'

import { createUser, deleteUserSessions, findUserByEmail, privateJson, requireAdmin } from '../auth'
import { now } from '../db'
import type { AppContext } from '../env'
import { EMAIL_PATTERN, hashPassword, normalizeEmail, passwordProblem } from '../../shared/password'
import { clearWorkspace, seedWorkspace } from '../seed'
import type { AdminUser, UserRole } from '../../shared/auth'

// The operator console. Every route needs role = admin (see requireAdmin).
export const admin = new Hono<AppContext>()

admin.use('*', requireAdmin)

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

type UserListRow = {
  id: string
  email: string
  name: string
  role: string
  created_at: number
  disabled_at: number | null
  workspace_name: string | null
  seeded_at: number | null
}

const mapUser = (row: UserListRow): AdminUser => ({
  id: row.id,
  email: row.email,
  name: row.name,
  role: row.role as UserRole,
  createdAt: Number(row.created_at),
  disabledAt: row.disabled_at === null || row.disabled_at === undefined ? null : Number(row.disabled_at),
  workspaceName: row.workspace_name ?? null,
  seededAt: row.seeded_at === null || row.seeded_at === undefined ? null : Number(row.seeded_at),
})

async function listUsers(db: D1Database): Promise<AdminUser[]> {
  const rows = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.created_at, u.disabled_at, w.name AS workspace_name, w.seeded_at
       FROM users u LEFT JOIN workspaces w ON w.owner_sub = u.id
       ORDER BY u.created_at ASC`,
    )
    .all<UserListRow>()
  return rows.results.map(mapUser)
}

async function activeAdmins(db: D1Database, excludeId: string): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND disabled_at IS NULL AND id != ?`)
    .bind(excludeId)
    .first<{ n: number }>()
  return Number(row?.n ?? 0)
}

admin.get('/users', async (c) => {
  return privateJson(c, { items: await listUsers(c.get('db')) })
})

admin.post('/users', async (c) => {
  const db = c.get('db')
  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const name = str(body.name, 80)
  const email = normalizeEmail(str(body.email, 200))
  const password = typeof body.password === 'string' ? body.password : ''
  const dealership = str(body.dealership, 60)
  const role: UserRole = body.role === 'admin' ? 'admin' : 'owner'

  if (!name) return c.json({ error: 'Enter a name.' }, 400)
  if (!EMAIL_PATTERN.test(email)) return c.json({ error: 'Enter a valid email address.' }, 400)
  const problem = passwordProblem(password)
  if (problem) return c.json({ error: problem }, 400)
  if (await findUserByEmail(db, email)) return c.json({ error: 'That email already has an account.' }, 409)

  try {
    await createUser(db, { email, name, password, role, workspace: dealership || `${name}'s dealership` })
  } catch (error) {
    if (await findUserByEmail(db, email)) return c.json({ error: 'That email already has an account.' }, 409)
    throw error
  }
  return privateJson(c, { items: await listUsers(db) }, 201)
})

/** Disable or enable an account, or change its role. You cannot lock yourself out. */
admin.patch('/users/:id', async (c) => {
  const db = c.get('db')
  const target = c.req.param('id')
  const me = c.get('user')
  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const row = await db.prepare(`SELECT id, role, disabled_at FROM users WHERE id = ?`).bind(target).first<{ id: string; role: string; disabled_at: number | null }>()
  if (!row) return c.json({ error: 'No such user.' }, 404)

  if (typeof body.role === 'string') {
    const role: UserRole = body.role === 'admin' ? 'admin' : 'owner'
    if (target === me.sub && role !== 'admin') return c.json({ error: 'You cannot remove your own admin role.' }, 400)
    if (row.role === 'admin' && role !== 'admin' && (await activeAdmins(db, target)) === 0) {
      return c.json({ error: 'Keep at least one active admin.' }, 400)
    }
    await db.prepare(`UPDATE users SET role = ? WHERE id = ?`).bind(role, target).run()
  }

  if (typeof body.disabled === 'boolean') {
    if (target === me.sub && body.disabled) return c.json({ error: 'You cannot disable your own account.' }, 400)
    if (body.disabled && row.role === 'admin' && (await activeAdmins(db, target)) === 0) {
      return c.json({ error: 'Keep at least one active admin.' }, 400)
    }
    await db.prepare(`UPDATE users SET disabled_at = ? WHERE id = ?`).bind(body.disabled ? now() : null, target).run()
    if (body.disabled) await deleteUserSessions(db, target)
  }

  return privateJson(c, { items: await listUsers(db) })
})

admin.post('/users/:id/password', async (c) => {
  const db = c.get('db')
  const target = c.req.param('id')
  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const password = typeof body.password === 'string' ? body.password : ''
  const problem = passwordProblem(password)
  if (problem) return c.json({ error: problem }, 400)
  const row = await db.prepare(`SELECT id FROM users WHERE id = ?`).bind(target).first<{ id: string }>()
  if (!row) return c.json({ error: 'No such user.' }, 404)
  await db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).bind(await hashPassword(password), target).run()
  // A new password signs every old session out.
  await deleteUserSessions(db, target)
  return privateJson(c, { ok: true })
})

admin.delete('/users/:id', async (c) => {
  const db = c.get('db')
  const target = c.req.param('id')
  if (target === c.get('user').sub) return c.json({ error: 'You cannot delete your own account.' }, 400)
  const row = await db.prepare(`SELECT id, role FROM users WHERE id = ?`).bind(target).first<{ id: string; role: string }>()
  if (!row) return c.json({ error: 'No such user.' }, 404)
  if (row.role === 'admin' && (await activeAdmins(db, target)) === 0) {
    return c.json({ error: 'Keep at least one active admin.' }, 400)
  }
  await clearWorkspace(db, target)
  await db.batch([
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(target),
    db.prepare(`DELETE FROM booking_settings WHERE owner_sub = ?`).bind(target),
    db.prepare(`DELETE FROM workspaces WHERE owner_sub = ?`).bind(target),
    db.prepare(`DELETE FROM users WHERE id = ?`).bind(target),
  ])
  return privateJson(c, { items: await listUsers(db) })
})

/** Restores the sample dealership in the shared demo workspace. */
admin.post('/demo/reset', async (c) => {
  const db = c.get('db')
  const demo = await findUserByEmail(db, 'demo@pitlane.app')
  if (!demo) return c.json({ error: 'The demo account is not seeded.' }, 404)
  await clearWorkspace(db, demo.id)
  await seedWorkspace(db, demo.id)
  return privateJson(c, { ok: true, items: await listUsers(db) })
})
