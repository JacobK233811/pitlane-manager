import { expect, test } from 'bun:test'

import { ensureWorkspace } from '../src/worker/routes/workspace'
import { WORKSPACE_TABLES, clearWorkspace, deleteUserAccount } from '../src/worker/seed'
import { MemoryD1 } from './support/sqlite-d1'

const OWNER = 'u_owner'
const OTHER = 'u_other'

// The clear owns the table list. The files table needs a key column, so the
// test creates it separately.
const DATA_TABLES = WORKSPACE_TABLES.filter((table) => table !== 'files')

function setup() {
  const memory = new MemoryD1()
  memory.sqlite.exec(`
    CREATE TABLE workspaces (owner_sub TEXT PRIMARY KEY, name TEXT NOT NULL, seeded_at INTEGER, reminder_hours INTEGER NOT NULL DEFAULT 24, created_at INTEGER NOT NULL);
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
  expect(ws.reminder_hours).toBe(24)
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM contacts WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })
})

function addRows(memory: MemoryD1, owner: string) {
  for (const table of DATA_TABLES) {
    memory.sqlite.prepare(`INSERT INTO ${table} (id, owner_sub) VALUES (?, ?)`).run(`${table}_${owner}`, owner)
  }
  memory.sqlite.prepare(`INSERT INTO files (id, owner_sub, key) VALUES (?, ?, ?)`).run(`file_${owner}`, owner, `${owner}/files/one`)
}

function countRows(memory: MemoryD1, table: string, owner: string) {
  return (memory.sqlite.query(`SELECT COUNT(*) AS n FROM ${table} WHERE owner_sub = ?`).get(owner) as { n: number }).n
}

function fakeBucket(keys: string[]) {
  const deleted: string[] = []
  let remaining = [...keys]
  const files = {
    list: async ({ prefix }: { prefix: string }) => ({
      objects: remaining.filter((key) => key.startsWith(prefix)).map((key) => ({ key })),
      truncated: false,
    }),
    delete: async (keys: string | string[]) => {
      const batch = Array.isArray(keys) ? keys : [keys]
      for (const key of batch) deleted.push(key)
      remaining = remaining.filter((key) => !batch.includes(key))
    },
  } as unknown as R2Bucket
  return { files, deleted }
}

test('clear removes every row and stored file', async () => {
  const { memory, db } = setup()
  memory.sqlite.prepare(`INSERT INTO workspaces (owner_sub, name, seeded_at, created_at) VALUES (?, ?, ?, ?)`).run(OWNER, 'Owner Lot', 111, 111)
  memory.sqlite.prepare(`INSERT INTO workspaces (owner_sub, name, seeded_at, created_at) VALUES (?, ?, ?, ?)`).run(OTHER, 'Other Lot', 222, 222)
  memory.sqlite.prepare(`INSERT INTO booking_settings (owner_sub, token) VALUES (?, ?)`).run(OWNER, 'book_owner')
  memory.sqlite.prepare(`INSERT INTO booking_settings (owner_sub, token) VALUES (?, ?)`).run(OTHER, 'book_other')
  addRows(memory, OWNER)
  addRows(memory, OTHER)

  const ownerFiles = [`${OWNER}/files/one`, `${OWNER}/avatars/ct_1`, `${OWNER}/orphan`]
  const { files, deleted } = fakeBucket([...ownerFiles, `${OTHER}/files/one`])
  await clearWorkspace(db, OWNER, files)

  for (const table of DATA_TABLES) {
    expect(countRows(memory, table, OWNER)).toBe(0)
    expect(countRows(memory, table, OTHER)).toBe(1)
  }
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM files WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM files WHERE owner_sub = ?`).get(OTHER)).toEqual({ n: 1 })
  // Avatars and orphaned uploads are R2 objects with no files row. The prefix
  // list catches them; the other workspace's object stays.
  expect(deleted.sort()).toEqual([...ownerFiles].sort())
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM booking_settings WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 1 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM booking_settings WHERE owner_sub = ?`).get(OTHER)).toEqual({ n: 1 })

  const ownerRow = memory.sqlite.query(`SELECT seeded_at FROM workspaces WHERE owner_sub = ?`).get(OWNER) as { seeded_at: number | null }
  expect(ownerRow.seeded_at).not.toBeNull()
  expect(ownerRow.seeded_at).not.toBe(111)
  const otherRow = memory.sqlite.query(`SELECT seeded_at FROM workspaces WHERE owner_sub = ?`).get(OTHER) as { seeded_at: number | null }
  expect(otherRow.seeded_at).toBe(222)
})

test('deleting a user removes every row and stored file', async () => {
  const { memory, db } = setup()
  memory.sqlite.prepare(`INSERT INTO users (id, email) VALUES (?, ?)`).run(OWNER, 'owner@example.com')
  memory.sqlite.prepare(`INSERT INTO users (id, email) VALUES (?, ?)`).run(OTHER, 'other@example.com')
  memory.sqlite.prepare(`INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)`).run('tok_owner', OWNER)
  memory.sqlite.prepare(`INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)`).run('tok_other', OTHER)
  memory.sqlite.prepare(`INSERT INTO booking_settings (owner_sub, token) VALUES (?, ?)`).run(OWNER, 'book_owner')
  memory.sqlite.prepare(`INSERT INTO booking_settings (owner_sub, token) VALUES (?, ?)`).run(OTHER, 'book_other')
  memory.sqlite.prepare(`INSERT INTO workspaces (owner_sub, name, seeded_at, created_at) VALUES (?, ?, ?, ?)`).run(OWNER, 'Owner Lot', 111, 111)
  memory.sqlite.prepare(`INSERT INTO workspaces (owner_sub, name, seeded_at, created_at) VALUES (?, ?, ?, ?)`).run(OTHER, 'Other Lot', 222, 222)
  addRows(memory, OWNER)
  addRows(memory, OTHER)

  const { files, deleted } = fakeBucket([
    `${OWNER}/files/one`,
    `${OWNER}/avatars/ct_1`,
    `${OWNER}/orphan`,
    `${OTHER}/files/one`,
  ])
  await deleteUserAccount(db, OWNER, files)

  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM users WHERE id = ?`).get(OWNER)).toEqual({ n: 0 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM users WHERE id = ?`).get(OTHER)).toEqual({ n: 1 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?`).get(OWNER)).toEqual({ n: 0 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?`).get(OTHER)).toEqual({ n: 1 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM booking_settings WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM booking_settings WHERE owner_sub = ?`).get(OTHER)).toEqual({ n: 1 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM workspaces WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM workspaces WHERE owner_sub = ?`).get(OTHER)).toEqual({ n: 1 })

  for (const table of DATA_TABLES) {
    expect(countRows(memory, table, OWNER)).toBe(0)
    expect(countRows(memory, table, OTHER)).toBe(1)
  }
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM files WHERE owner_sub = ?`).get(OWNER)).toEqual({ n: 0 })
  expect(memory.sqlite.query(`SELECT COUNT(*) AS n FROM files WHERE owner_sub = ?`).get(OTHER)).toEqual({ n: 1 })
  expect(deleted.sort()).toEqual([`${OWNER}/avatars/ct_1`, `${OWNER}/files/one`, `${OWNER}/orphan`])
})
