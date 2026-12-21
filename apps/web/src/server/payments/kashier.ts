import { GatewayError, SignatureError, major, type Gateway, type GatewayConfig, type PaymentOutcome } from './types';
import { hmacHex, sameSignature } from './crypto';

/**
 * Kashier, Egypt. Hosted checkout (checkout.kashier.io) with an order hash;
 * results come back as a signed redirect and a signed webhook.
 */

/** Hash that authorises the checkout for this exact order and amount. */
export function kashierOrderHash(apiKey: string, merchantId: string, orderId: string, amount: string, currency: string, customerReference?: string) {
  const path = `/?payment=${merchantId}.${orderId}.${amount}.${currency}${customerReference ? `.${customerReference}` : ''}`;
  return hmacHex('sha256', apiKey, path);
}

/** The redirect's signed fields, in Kashier's fixed order (missing ones read "null"). */
export const KASHIER_REDIRECT_FIELDS = ['paymentStatus', 'cardDataToken', 'maskedCard', 'merchantOrderId', 'orderId', 'cardBrand', 'orderReference', 'transactionId', 'amount', 'currency'] as const;

export function kashierRedirectSignature(apiKey: string, query: Record<string, string>) {
  return hmacHex('sha256', apiKey, KASHIER_REDIRECT_FIELDS.map((f) => `${f}=${query[f] ?? 'null'}`).join('&'));
}

/** Older form of the same signature: every param but signature and mode, in the order received. */
export function kashierRedirectSignatureLoose(apiKey: string, query: Array<[string, string]>) {
  const data = query
    .filter(([k]) => k !== 'signature' && k !== 'mode')
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return hmacHex('sha256', apiKey, data);
}

const rfc3986 = (v: string) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** Signature on the webhook: the fields named in signatureKeys, sorted, URL-encoded. */
export function kashierWebhookSignature(apiKey: string, data: Record<string, unknown>) {
  const keys = [...((data.signatureKeys as string[] | undefined) ?? [])].sort();
  const str = keys.map((k) => `${k}=${rfc3986(data[k] === undefined || data[k] === null ? '' : String(data[k]))}`).join('&');
  return hmacHex('sha256', apiKey, str);
}

const fep = (cfg: GatewayConfig) => (cfg.mode === 'live' ? 'https://fep.kashier.io' : 'https://test-fep.kashier.io');
const toCents = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Math.round(Number(v) * 100));

function statusOf(s: unknown, event?: string): PaymentOutcome['status'] {
  const v = String(s ?? '').toUpperCase();
  if (event === 'refund' && v === 'SUCCESS') return 'refunded';
  if (v === 'SUCCESS' || v === 'CAPTURED') return 'paid';
  if (v === 'PENDING' || v === 'INITIATED') return 'pending';
  return 'failed';
}

export const kashier: Gateway = {
  id: 'kashier',
  name: 'Kashier',
  fields: [
    { key: 'merchantId', label: 'Merchant ID', secret: false, required: true, help: 'Shown at the top of the Kashier dashboard, e.g. MID-1234-567.', placeholder: 'MID-…' },
    { key: 'apiKey', label: 'Payment API key', secret: true, required: true, help: 'Integrate now → Payment API keys. Signs checkouts and verifies results.' },
    { key: 'secretKey', label: 'Secret key', secret: true, required: true, help: 'Integrate now → Secret keys. Used for refunds.' },
    { key: 'allowedMethods', label: 'Payment methods', secret: false, required: false, help: 'Comma-separated: card, wallet, bank_installments. Empty means card and wallet.', placeholder: 'card,wallet' },
  ],

  validate(cfg) {
    const problems: string[] = [];
    if (cfg.values.merchantId && !/^MID-[\w-]+$/i.test(cfg.values.merchantId)) problems.push('The merchant ID should look like MID-1234-567.');
    return problems;
  },

  async createCheckout(cfg, input) {
    const amount = major(input.amountCents);
    const { merchantId, apiKey } = cfg.values;
    const url = new URL('https://checkout.kashier.io/');
    const params: Record<string, string> = {
      merchantId: merchantId!,
      orderId: input.paymentId,
      amount,
      currency: input.currency,
      hash: kashierOrderHash(apiKey!, merchantId!, input.paymentId, amount, input.currency),
      mode: cfg.mode,
      merchantRedirect: input.returnUrl,
      serverWebhook: input.webhookUrl,
      allowedMethods: (cfg.values.allowedMethods || 'card,wallet').replace(/\s+/g, ''),
      display: input.locale,
      brandColor: '#1d1d1f',
    };
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return { redirectUrl: url.toString() };
  },

  async handleWebhook(cfg, req) {
    const body = JSON.parse(req.rawBody || '{}') as { event?: string; data?: Record<string, unknown> };
    if (body.event && body.event !== 'pay' && body.event !== 'refund') return null;
    const data = body.data;
    if (!data) throw new SignatureError('kashier', 'webhook has no data');
    const received = req.headers['x-kashier-signature'];
    if (!sameSignature(kashierWebhookSignature(cfg.values.apiKey!, data), received)) throw new SignatureError('kashier', 'signature does not match');
    return {
      paymentId: String(data.merchantOrderId ?? ''),
      status: statusOf(data.status, body.event),
      amountCents: toCents(data.amount),
      providerTxnId: data.transactionId ? String(data.transactionId) : undefined,
      providerOrderId: data.kashierOrderId ? String(data.kashierOrderId) : undefined,
      raw: body,
    };
  },

  async handleReturn(cfg, query) {
    const key = cfg.values.apiKey!;
    const ok =
      sameSignature(kashierRedirectSignature(key, query), query.signature) ||
      sameSignature(kashierRedirectSignatureLoose(key, Object.entries(query)), query.signature);
    if (!ok) return null;
    return {
      paymentId: query.merchantOrderId ?? '',
      status: statusOf(query.paymentStatus),
      amountCents: toCents(query.amount),
      providerTxnId: query.transactionId,
      providerOrderId: query.orderId,
      raw: query,
    };
  },

  async refund(cfg, input, http) {
    const res = await http(`${fep(cfg)}/v3/orders/${encodeURIComponent(input.providerOrderId)}`, {
      method: 'PUT',
      headers: { authorization: cfg.values.secretKey!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiOperation: 'REFUND', reason: 'Booking cancelled', transaction: { amount: Number(major(input.amountCents)) } }),
    });
    const body = (res.json ?? {}) as { status?: string; response?: { status?: string }; messages?: unknown };
    const st = String(body.response?.status ?? body.status ?? '').toUpperCase();
    if (res.status >= 300 || (st && st !== 'SUCCESS')) throw new GatewayError('kashier', 'refund refused', body);
  },
};
