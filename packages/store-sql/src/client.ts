// A small SQL client interface, so that one store runs on SQLite, PGlite and Postgres
// (ADR 0024). SQL text uses `?` placeholders; the Postgres adapters change them to `$1`, `$2`.
// The adapters use structural types, so the package does not depend on the drivers.

export type SqlDialect = 'sqlite' | 'postgres'

export interface SqlExecutor {
  /** Runs one statement and gives its rows (none for a statement that is not a query). */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
}

export interface SqlClient extends SqlExecutor {
  readonly dialect: SqlDialect
  /** Runs `action` in one transaction. It rolls back when `action` throws. */
  transaction<T>(action: (tx: SqlExecutor) => Promise<T>): Promise<T>
}

function serial(): <T>(action: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve()
  return action => {
    const run = tail.then(action, action)
    tail = run.catch(() => undefined)
    return run
  }
}

/** Changes each `?` to `$1`, `$2` and so on. */
export function toPostgresPlaceholders(sql: string): string {
  let index = 0
  return sql.replace(/\?/g, () => `$${++index}`)
}

/** The part of a better-sqlite3 `Database` that the adapter uses. */
export interface SqliteDatabase {
  prepare(sql: string): {
    reader: boolean
    all(...params: unknown[]): unknown[]
    run(...params: unknown[]): unknown
  }
  exec(sql: string): unknown
}

/**
 * An adapter for a better-sqlite3 database. better-sqlite3 is synchronous, so the adapter runs
 * one operation at a time; a transaction holds the database until it ends.
 */
export function sqliteClient(db: SqliteDatabase): SqlClient {
  const queue = serial()
  const direct: SqlExecutor = {
    async query<T>(sql: string, params: unknown[] = []) {
      const statement = db.prepare(sql)
      if (statement.reader) return statement.all(...params) as T[]
      statement.run(...params)
      return []
    },
  }
  return {
    dialect: 'sqlite',
    query: (sql, params) => queue(() => direct.query(sql, params)),
    transaction(action) {
      return queue(async () => {
        db.exec('BEGIN IMMEDIATE')
        try {
          const result = await action(direct)
          db.exec('COMMIT')
          return result
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      })
    },
  }
}

/** The part of a PGlite database that the adapter uses. */
export interface PgliteDatabase {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>
  transaction<T>(
    action: (tx: {
      query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>
    }) => Promise<T>,
  ): Promise<T>
}

/** An adapter for a PGlite database (Postgres in WebAssembly). */
export function pgliteClient(db: PgliteDatabase): SqlClient {
  const wrap = (target: Pick<PgliteDatabase, 'query'>): SqlExecutor => ({
    async query<T>(sql: string, params: unknown[] = []) {
      return (await target.query(toPostgresPlaceholders(sql), params)).rows as T[]
    },
  })
  return {
    dialect: 'postgres',
    ...wrap(db),
    transaction: action => db.transaction(tx => action(wrap(tx))),
  }
}

/** The part of a `pg` connection that the adapter uses. */
export interface PgConnection {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>
}

/** The part of a `pg` `Pool` that the adapter uses. */
export interface PgPool extends PgConnection {
  connect(): Promise<PgConnection & { release(): void }>
}

/** An adapter for a `pg` pool. A transaction takes one connection of the pool. */
export function pgClient(pool: PgPool): SqlClient {
  const wrap = (target: PgConnection): SqlExecutor => ({
    async query<T>(sql: string, params: unknown[] = []) {
      return (await target.query(toPostgresPlaceholders(sql), params)).rows as T[]
    },
  })
  return {
    dialect: 'postgres',
    ...wrap(pool),
    async transaction(action) {
      const connection = await pool.connect()
      try {
        await connection.query('BEGIN')
        try {
          const result = await action(wrap(connection))
          await connection.query('COMMIT')
          return result
        } catch (error) {
          await connection.query('ROLLBACK')
          throw error
        }
      } finally {
        connection.release()
      }
    },
  }
}
