import { closeSql, getSql } from './client';
import { migrate, resetDatabase } from './migrate';
import { seed } from './seed';

const cmd = process.argv[2];
const sql = getSql();
try {
  if (cmd === 'reset') {
    await resetDatabase(sql);
    console.log('database reset');
  }
  if (cmd === 'migrate' || cmd === 'reset' || cmd === 'seed') {
    const applied = await migrate(sql, console.log);
    if (!applied.length) console.log('migrations up to date');
  }
  if (cmd === 'seed' || cmd === 'reset') {
    await seed(sql);
    console.log('seed data ready');
  }
  if (!['migrate', 'seed', 'reset'].includes(cmd ?? '')) {
    console.error('usage: cli.ts migrate|seed|reset');
    process.exitCode = 1;
  }
} finally {
  await closeSql();
}
