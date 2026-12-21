// Sends due texts and pushes once, or every minute with --watch.
import { closeSql } from '@shortcut/db';
import { processDueNotifications } from '../src/server/notifications';

const watch = process.argv.includes('--watch');
do {
  const r = await processDueNotifications();
  if (r.sent || r.failed || r.skipped) console.log(new Date().toISOString(), r);
  if (watch) await new Promise((res) => setTimeout(res, 60_000));
} while (watch);
await closeSql();
