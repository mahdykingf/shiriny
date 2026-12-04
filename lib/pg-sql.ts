import { Pool } from 'pg'

/**
 * جایگزین ساده برای درایور Neon: همان سینتکس قبلی را نگه می‌دارد
 *   await sql`SELECT * FROM t WHERE id = ${id}`
 *   await sql.transaction([sql`...`, sql`...`])
 * ولی به یک PostgreSQL معمولی (روی همان سرور) با کتابخانهٔ استاندارد `pg` وصل می‌شود.
 * هیچ سرویس خارجی لازم نیست.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>

/** کوئری تنبل: تا وقتی await نشود (یا داخل transaction نیاید) اجرا نمی‌شود — مثل رفتار Neon. */
export class Query implements PromiseLike<Row[]> {
  constructor(
    readonly text: string,
    readonly values: unknown[],
    private readonly runner: (q: Query) => Promise<Row[]>,
  ) {}

  then<A = Row[], B = never>(onfulfilled?: ((v: Row[]) => A | PromiseLike<A>) | null, onrejected?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
    return this.runner(this).then(onfulfilled, onrejected)
  }
  catch<B = never>(onrejected?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<Row[] | B> {
    return this.runner(this).catch(onrejected)
  }
  finally(onfinally?: (() => void) | null): Promise<Row[]> {
    return this.runner(this).finally(onfinally)
  }
}

export interface SqlClient {
  (strings: TemplateStringsArray, ...values: unknown[]): Query
  transaction(queries: Query[] | ((sql: SqlClient) => Query[])): Promise<Row[][]>
}

const globalForPg = globalThis as unknown as { __shayestehPool?: Pool; __shayestehSql?: SqlClient }

function getPool(url: string): Pool {
  if (!globalForPg.__shayestehPool) {
    const pool = new Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX) || 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    })
    // خطای اتصال‌های بیکار نباید کل برنامه را از کار بیندازد
    pool.on('error', (e) => console.error('[pg] idle client error', e))
    globalForPg.__shayestehPool = pool
  }
  return globalForPg.__shayestehPool
}

export function createSql(url: string): SqlClient {
  if (globalForPg.__shayestehSql) return globalForPg.__shayestehSql
  const pool = getPool(url)

  const runner = async (q: Query): Promise<Row[]> => (await pool.query(q.text, q.values)).rows

  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0]
    for (let i = 0; i < values.length; i++) text += `$${i + 1}${strings[i + 1]}`
    return new Query(text, values, runner)
  }) as SqlClient

  sql.transaction = async (input) => {
    const queries = typeof input === 'function' ? input(sql) : input
    if (queries.length === 0) return []
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const out: Row[][] = []
      for (const q of queries) out.push((await client.query(q.text, q.values)).rows)
      await client.query('COMMIT')
      return out
    } catch (e) {
      try {
        await client.query('ROLLBACK')
      } catch {
        /* اتصال خراب است؛ نادیده */
      }
      throw e
    } finally {
      client.release()
    }
  }

  globalForPg.__shayestehSql = sql
  return sql
}
