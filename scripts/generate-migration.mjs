// Turns the D1 schema in src/worker/db.ts into a Postgres migration, so the
// cloud database starts with the same tables the Worker creates at runtime.
//
//   node scripts/generate-migration.mjs migrations/<file>.sql   # write
//   node scripts/generate-migration.mjs --check                 # compare
//
// Types: INTEGER holds millisecond timestamps and counts, so it becomes BIGINT
// (a Postgres INTEGER tops out at 2147483647); REAL becomes double precision.
import fs from 'node:fs'
import path from 'node:path'

const SCHEMA_ARRAY = /const SCHEMA = \[([\s\S]*?)\n\]\n/

function readSchema() {
  const source = fs.readFileSync('src/worker/db.ts', 'utf8')
  const match = SCHEMA_ARRAY.exec(source)
  if (!match) throw new Error('Could not find the SCHEMA array in src/worker/db.ts')
  return [...match[1].matchAll(/`([\s\S]*?)`/g)].map((m) => m[1].trim())
}

function render() {
  const statements = readSchema()
  const tables = []

  const postgres = statements.map((sql) => {
    const text = sql
      .replace(/CREATE TABLE IF NOT EXISTS (\w+)/i, (_, name) => {
        tables.push(name)
        return `create table if not exists public.${name}`
      })
      .replace(/CREATE INDEX IF NOT EXISTS (\w+) ON (\w+)/i, 'create index if not exists $1 on public.$2')
      .replace(/\bINTEGER\b/g, 'bigint')
      .replace(/\bREAL\b/g, 'double precision')
    return `${text};`
  })

  // The runtime MIGRATIONS list adds these columns to databases created by an
  // earlier version. A fresh database gets them in the first migration instead.
  const folded = [
    'alter table public.contacts add column if not exists source text;',
    'alter table public.contacts add column if not exists interest text;',
    'alter table public.contacts add column if not exists trade_in text;',
    'alter table public.deals add column if not exists vehicle_id text;',
    'alter table public.deals add column if not exists trade_in_value bigint not null default 0;',
  ]

  // The app reads and writes through the service connection, which bypasses RLS.
  // With RLS on and no policies or grants, the public Data API can read nothing.
  const rls = tables.map((name) => `alter table public.${name} enable row level security;`)

  const header = `-- Initial Pitlane schema: ${tables.length} tables, generated from
-- src/worker/db.ts by scripts/generate-migration.mjs.
`

  return { text: [header, ...postgres, '', ...folded, '', ...rls, ''].join('\n'), tables, count: postgres.length }
}

const arg = process.argv[2]

if (arg === '--check') {
  // The initial migration is the only file the schema generator owns. A later
  // migration that changes the schema needs its own row here, so the check
  // keeps pointing at the file it generated.
  const folder = 'migrations'
  const initial = fs.readdirSync(folder).find((name) => name.endsWith('_initial_schema.sql'))
  if (!initial) {
    console.error('No migrations/*_initial_schema.sql file to compare with.')
    process.exit(1)
  }
  const file = path.join(folder, initial)
  const current = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const { text } = render()
  if (current !== text) {
    console.error(`Schema drift: ${file} does not match src/worker/db.ts.`)
    console.error('Write the change as a new migration; do not edit an applied one.')
    process.exit(1)
  }
  console.log(`Schema matches ${file}.`)
} else if (arg) {
  const { text, tables, count } = render()
  fs.writeFileSync(arg, text)
  console.log(`Wrote ${arg}: ${tables.length} tables, ${count} statements`)
} else {
  console.error('Usage: node scripts/generate-migration.mjs <migration.sql> | --check')
  process.exit(1)
}
