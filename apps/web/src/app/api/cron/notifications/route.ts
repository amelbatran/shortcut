import { config } from '@/server/config';
import { processDueNotifications } from '@/server/notifications';

/** Call every minute from a scheduler: Authorization: Bearer $CRON_SECRET */
export async function GET(req: Request) {
  const secret = config.cronSecret;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: { code: 'unauthorized', message: 'Bad cron secret' } }, { status: 401 });
  }
  return Response.json(await processDueNotifications());
}
