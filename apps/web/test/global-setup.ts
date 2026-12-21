import { closeSql, getSql, migrate, resetDatabase } from '@shortcut/db';

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://shortcut:shortcut@localhost:5432/shortcut_test';
  const sql = getSql(url);
  await resetDatabase(sql);
  await migrate(sql);
  await closeSql(url);
}
