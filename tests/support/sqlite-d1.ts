import { Database } from 'bun:sqlite'

// A small D1 stand-in on top of an in-memory SQLite database, so the data
// lifecycle runs against real SQL instead of a fake that only checks calls.
export class Statement {
  constructor(
    private db: Database,
    private sql: string,
    private args: unknown[] = [],
  ) {}

  bind(...args: unknown[]) {
    return new Statement(this.db, this.sql, args)
  }

  async first<T>() {
    return (this.db.query(this.sql).get(...this.args) as T | undefined) ?? null
  }

  async all() {
    return { results: this.db.query(this.sql).all(...this.args), success: true, meta: {} }
  }

  async run() {
    const result = this.db.query(this.sql).run(...this.args)
    return { success: true, meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } }
  }
}

export class MemoryD1 {
  readonly sqlite = new Database(':memory:')

  prepare(sql: string) {
    return new Statement(this.sqlite, sql)
  }

  async batch(statements: Statement[]) {
    const results = []
    for (const statement of statements) results.push(await statement.run())
    return results
  }
}
