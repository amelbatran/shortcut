import { getSql, type Db, type Sql } from '@shortcut/db';

export type { Db, Sql };

/** The shared connection pool. */
export function db(): Sql {
  return getSql();
}
