// Turns the D1 schema in src/worker/db.ts into a Postgres migration, so the
// cloud database starts with the same tables the Worker creates at runtime.
//
//   node scripts/generate-migration.mjs migrations/<file>.sql
//
// Types: INTEGER holds millisecond timestamps and counts, so it becomes BIGINT
// (a Postgres INTEGER tops out at 2147483647); REAL becomes double precision.
import fs from 'node:fs'

const target = process.argv[2]
if (!target) {
  console.error('Usage: node scripts/generate-migration.mjs <migration.sql>')
  process.exit(1)
}

const source = fs.readFileSync('src/worker/db.ts', 'utf8')
const start = source.indexOf('const SCHEMA = [')
const end = source.indexOf('\n]\n', start)
if (start === -1 || end === -1) {
  console.error('Could not find the SCHEMA array in src/worker/db.ts')
  process.exit(1)
}

const statements = [...source.slice(start, end).matchAll(/`([\s\S]*?)`/g)].map((m) => m[1].trim())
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

// Columns added later by the runtime MIGRATIONS list, folded into the first
// migration so a fresh database gets them all at once.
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

fs.writeFileSync(target, [header, ...postgres, '', ...folded, '', ...rls, ''].join('\n'))
console.log(`Wrote ${target}: ${tables.length} tables, ${postgres.length} statements`)
