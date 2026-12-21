import postgres from 'postgres';

export type Sql = postgres.Sql<Record<string, unknown>>;
export type TxSql = postgres.TransactionSql<Record<string, unknown>>;
/** Either the pool or a transaction: services accept both. */
export type Db = Sql | TxSql;

const globalForDb = globalThis as unknown as { __shortcutSql?: Map<string, Sql> };

/** One pool per connection string, reused across hot reloads in development. */
export function getSql(url = process.env.DATABASE_URL): Sql {
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  globalForDb.__shortcutSql ??= new Map();
  const existing = globalForDb.__shortcutSql.get(url);
  if (existing) return existing;
  const sql: Sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    onnotice: () => {},
    transform: postgres.camel,
    types: {
      bigint: postgres.BigInt,
      // Plain dates stay "YYYY-MM-DD" strings: as JS Dates they would shift with the server's time zone.
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  }) as unknown as Sql;
  globalForDb.__shortcutSql.set(url, sql);
  return sql;
}

export async function closeSql(url = process.env.DATABASE_URL): Promise<void> {
  const sql = url ? globalForDb.__shortcutSql?.get(url) : undefined;
  if (sql) {
    await sql.end({ timeout: 5 });
    globalForDb.__shortcutSql!.delete(url!);
  }
}
