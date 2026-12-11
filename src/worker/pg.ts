// A small D1-compatible surface over Postgres, so the Worker routes and the
// seed code run unchanged on AWS Amplify. Credentials come from the branch's
// short-lived Postgres relay token (@aws-amplifygen3/db-js).
import { createDatabaseConnector } from '@aws-amplifygen3/db-js'
import pg from 'pg'

// Counts, sums and averages come back as bigint or numeric, which node-postgres
// returns as strings. The app treats every number as a number.
pg.types.setTypeParser(20, (value) => (value === null ? null : Number(value)))
pg.types.setTypeParser(1700, (value) => (value === null ? null : Number(value)))

const SCHEMA_TIMESTAMP = /^(\s*)([a-z_]+_at)\s+INTEGER\b/gm

export function translate(sql: string): string {
  let text = sql
    .replace(/CAST\(\s*strftime\(\s*'%s'\s*,\s*'now'\s*\)\s+AS\s+INTEGER\s*\)\s*\*\s*1000/gi, '((EXTRACT(EPOCH FROM now()) * 1000)::bigint)')
    .replace(/\bLIKE\b/g, 'ILIKE')

  if (/^\s*CREATE TABLE/i.test(text)) {
    // Millisecond timestamp columns do not fit a Postgres INTEGER.
    text = text.replace(SCHEMA_TIMESTAMP, '$1$2 BIGINT')
  }

  let out = ''
  let params = 0
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inString) {
      out += char
      if (char === "'") {
        if (text[i + 1] === "'") {
          out += "'"
          i++
        } else {
          inString = false
        }
      }
      continue
    }
    if (char === "'") {
      inString = true
      out += char
      continue
    }
    if (char === '?') {
      params++
      out += `$${params}`
      continue
    }
    out += char
  }
  return out
}

type Queryable = { query: (text: string, values?: unknown[]) => Promise<pg.QueryResult<Record<string, unknown>>> }

export interface QueryMeta {
  changes: number
  last_row_id: number
}

export interface QueryResult<T> {
  results: T[]
  success: true
  meta: QueryMeta
}

class Statement {
  constructor(
    private readonly database: PgDatabase,
    readonly sql: string,
    readonly values: unknown[] = [],
  ) {}

  bind(...values: unknown[]): Statement {
    return new Statement(this.database, this.sql, values)
  }

  async runOn(client: Queryable): Promise<QueryResult<Record<string, unknown>>> {
    const result = await client.query(translate(this.sql), this.values)
    return { results: result.rows, success: true, meta: { changes: result.rowCount ?? 0, last_row_id: 0 } }
  }

  async run(): Promise<QueryResult<Record<string, unknown>>> {
    return this.runOn(this.database)
  }

  async all<T = Record<string, unknown>>(): Promise<QueryResult<T>> {
    const result = await this.database.query(translate(this.sql), this.values)
    return { results: result.rows as T[], success: true, meta: { changes: result.rowCount ?? 0, last_row_id: 0 } }
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const { results } = await this.all<Record<string, unknown>>()
    if (!results.length) return null
    if (column) return (results[0][column] ?? null) as T | null
    return results[0] as T
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const { results } = await this.all<Record<string, unknown>>()
    return results.map((row) => Object.values(row)) as T[]
  }
}

let poolPromise: Promise<pg.Pool> | null = null

function getPool(): Promise<pg.Pool> {
  if (!poolPromise) {
    poolPromise = (async () => {
      const connector = createDatabaseConnector()
      const config = await connector.pgConfig()
      return new pg.Pool({ ...config, max: 4 })
    })().catch((error) => {
      poolPromise = null
      throw error
    })
  }
  return poolPromise
}

export class PgDatabase {
  prepare(sql: string): Statement {
    return new Statement(this, sql)
  }

  async query(text: string, values: unknown[] = []): Promise<pg.QueryResult<Record<string, unknown>>> {
    const pool = await getPool()
    return pool.query(text, values)
  }

  async batch(statements: Statement[]): Promise<QueryResult<Record<string, unknown>>[]> {
    const pool = await getPool()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const results: QueryResult<Record<string, unknown>>[] = []
      for (const statement of statements) results.push(await statement.runOn(client))
      await client.query('COMMIT')
      return results
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined)
      throw error
    } finally {
      client.release()
    }
  }

  async exec(): Promise<QueryResult<Record<string, unknown>>> {
    return { results: [], success: true, meta: { changes: 0, last_row_id: 0 } }
  }
}

let database: PgDatabase | null = null

export function getDatabase(): PgDatabase {
  if (!database) database = new PgDatabase()
  return database
}
