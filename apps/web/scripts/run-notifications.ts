// Sends due texts and pushes, and releases slots held for payments that never came.
// Runs once, or every minute with --watch.
import { closeSql } from '@shortcut/db';
import { processDueNotifications } from '../src/server/notifications';
import { sweepExpiredHolds } from '../src/server/payments/service';

const watch = process.argv.includes('--watch');
do {
  const released = await sweepExpiredHolds();
  const r = await processDueNotifications();
  if (r.sent || r.failed || r.skipped || released) console.log(new Date().toISOString(), { ...r, releasedHolds: released });
  if (watch) await new Promise((res) => setTimeout(res, 60_000));
} while (watch);
await closeSql();
