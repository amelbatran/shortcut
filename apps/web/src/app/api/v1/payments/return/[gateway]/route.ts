import { handleReturn } from '@/server/payments/service';

/** The payer's browser coming back from the gateway's payment page. */
async function back(req: Request, { params }: { params: Promise<{ gateway: string }> }) {
  const { gateway } = await params;
  const url = new URL(req.url);
  const query = Object.fromEntries(url.searchParams);
  if (req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    form?.forEach((v, k) => (query[k] ??= String(v)));
  }
  const to = await handleReturn(gateway, query);
  if (to.startsWith('http')) return Response.redirect(to, 303);
  // App deep link: some in-app browsers will not follow a redirect to a custom scheme, so offer a button too.
  const safe = to.replace(/[<>"']/g, '');
  return new Response(
    `<!doctype html><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=${safe}"><body style="font-family:system-ui;padding:32px;text-align:center;background:#fcfaf2;color:#1c1c1c"><p><a href="${safe}" style="display:inline-block;padding:14px 22px;background:#961a0c;color:#fcfaf2;border-radius:12px;text-decoration:none">Back to Shortcut · العودة إلى شورتكت</a></p></body>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

export const GET = back;
export const POST = back;
