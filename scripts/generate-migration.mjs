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

  return {
    text: [header, ...postgres, '', ...folded, '', ...rls, ''].join('\n'),
    statements: [...postgres, ...folded, ...rls],
    tables,
    count: postgres.length,
  }
}

const normalize = (sql) =>
  sql
    .replace(/\r\n/g, '\n')
    .replace(/--[^\n]*/g, '')
    .replace(/\s+/g, ' ')
    .replace(/;\s*$/, '')
    .trim()
    .toLowerCase()

const arg = process.argv[2]

if (arg === '--check') {
  // The initial migration holds the schema as it shipped. A later migration
  // adds new tables, so every statement in db.ts must appear in one of them.
  // A new table without its own migration, or an edited column, fails here.
  const folder = 'migrations'
  const files = fs.readdirSync(folder).filter((name) => name.endsWith('.sql'))
  const initial = files.find((name) => name.endsWith('_initial_schema.sql'))
  if (!initial) {
    console.error('No migrations/*_initial_schema.sql file to compare with.')
    process.exit(1)
  }
  const initialText = fs.readFileSync(path.join(folder, initial), 'utf8')
  const laterText = files
    .filter((name) => name !== initial)
    .map((name) => fs.readFileSync(path.join(folder, name), 'utf8'))
    .join('\n')
  const pool = normalize(`${initialText}\n${laterText}`)
  const { statements, tables } = render()

  const missing = statements.filter((sql) => !pool.includes(normalize(sql)))
  const dropped = tables.filter((name) => !initialText.includes(`public.${name}`) && !laterText.includes(`public.${name}`))

  if (missing.length || dropped.length) {
    console.error(`Schema drift: ${missing.length} statement(s) in src/worker/db.ts have no migration.`)
    for (const sql of missing) console.error(`  ${sql.split('\n')[0].slice(0, 120)}`)
    if (dropped.length) console.error(`  tables with no migration: ${dropped.join(', ')}`)
    console.error(`Add a new migration under ${folder}/; do not edit an applied one.`)
    process.exit(1)
  }
  console.log(`Schema matches ${files.length} migration file(s).`)
} else if (arg) {
  const { text, tables, count } = render()
  fs.writeFileSync(arg, text)
  console.log(`Wrote ${arg}: ${tables.length} tables, ${count} statements`)
} else {
  console.error('Usage: node scripts/generate-migration.mjs <migration.sql> | --check')
  process.exit(1)
}
