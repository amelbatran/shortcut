import { handleWebhook } from '@/server/payments/service';
import { SignatureError } from '@/server/payments/types';

/**
 * Server-to-server results from Paymob, Kashier or Geidea. Not wrapped in
 * route(): there is no user or CSRF here, only the gateway's signature.
 */
export async function POST(req: Request, { params }: { params: Promise<{ gateway: string }> }) {
  const { gateway } = await params;
  const url = new URL(req.url);
  const rawBody = await req.text();
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
  try {
    return Response.json(await handleWebhook(gateway, { rawBody, headers, query: Object.fromEntries(url.searchParams) }));
  } catch (err) {
    if (err instanceof SignatureError) return Response.json({ error: 'bad signature' }, { status: 401 });
    if (err instanceof SyntaxError) return Response.json({ error: 'bad body' }, { status: 400 });
    console.error('[payments] webhook failed', err);
    // A 500 makes the gateway retry later, which is what we want for our own faults.
    return Response.json({ error: 'internal' }, { status: 500 });
  }
}
