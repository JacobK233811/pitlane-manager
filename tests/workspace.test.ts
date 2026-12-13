import { expect, test } from 'bun:test'

import { ensureWorkspace } from '../src/worker/routes/workspace'
import { clearWorkspace } from '../src/worker/seed'
import { MemoryD1 } from './support/sqlite-d1'

const OWNER = 'u_owner'

// Every table that clearWorkspace empties. The test schema keeps the columns
// that the clear and its file lookup use.
const DATA_TABLES = [
  'ai_messages',
  'ai_sessions',
  'ai_knowledge',
  'ai_agents',
  'vendor_jobs',
  'vendor_slots',
  'vendors',
  'auction_purchases',
  'reviews',
  'automations',
  'appointment_reminders',
  'appointments',
  'messages',
  'conversations',
  'vehicles',
  'activities',
  'tasks',
  'deals',
  'contacts',
  'companies',
]

function setup() {
  const memory = new MemoryD1()
  memory.sqlite.exec(`
    CREATE TABLE workspaces (owner_sub TEXT PRIMARY KEY, name TEXT NOT NULL, seeded_at INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE files (id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL, key TEXT NOT NULL);
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL);
    CREATE TABLE booking_settings (owner_sub TEXT PRIMARY KEY, token TEXT NOT NULL);
    ${DATA_TABLES.map((table) => `CREATE TABLE ${table} (id TEXT PRIMARY KEY, owner_sub TEXT NOT NULL);`).join('\n    ')}
  `)
  return { memory, db: memory as unknown as D1Database }
}

test('clear keeps the workspace empty on the next load', async () => {
  const { memory, db } = setup()
  memory.sqlite.prepare(`INSERT INTO workspaces (owner_sub, name, seeded_at, created_at) VALUES (?, ?, ?, ?)`).run(OWNER, 'Owner Lot', 111, 111)
  memory.sqlite.prepare(`INSERT INTO contacts (id, owner_sub) VALUES (?, ?)`).run('ct_1', OWNER)

  await clearWorkspace(db, OWNER)

  const cleared = memory.sqlite.query(`SELECT seeded_at FROM workspaces WHERE owner_sub = ?`).get(OWNER) as { seeded_at: number | null }
  expect(cleared.seeded_at).not.toBeNull()
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM contacts WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })

  // The next /api/me call runs ensureWorkspace. It must not seed the data again.
  const ws = await ensureWorkspace(db, OWNER, 'Owner Lot')
  expect(ws.name).toBe('Owner Lot')
  expect(ws.seeded_at).not.toBeNull()
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM contacts WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })
})
