import { GatewayError, SignatureError, type Gateway, type GatewayConfig, type PaymentOutcome } from './types';
import { hmacHex, pick, sameSignature } from './crypto';

/**
 * Paymob (Accept), Egypt. Intention API + Unified Checkout; results arrive as a
 * signed "transaction processed" callback (HMAC-SHA512 over 20 fields).
 *
 * Built from Paymob's published integration flow as implemented by two
 * independent open-source SDKs; run one test payment in Paymob's test mode
 * before going live.
 */
export const PAYMOB_HMAC_FIELDS = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occured',
  'has_parent_transaction',
  'id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success',
] as const;

/** The redirect back to us carries the same fields flat, with "order" for order.id. */
const REDIRECT_FIELDS = PAYMOB_HMAC_FIELDS.map((f) => (f === 'order.id' ? 'order' : f));

export const paymobCallbackHmac = (obj: unknown, secret: string) => hmacHex('sha512', secret, PAYMOB_HMAC_FIELDS.map((f) => pick(obj, f)).join(''));
export const paymobRedirectHmac = (q: Record<string, string>, secret: string) => hmacHex('sha512', secret, REDIRECT_FIELDS.map((f) => q[f] ?? '').join(''));

const base = (cfg: GatewayConfig) => (cfg.values.baseUrl || 'https://accept.paymob.com').replace(/\/$/, '');
const truthy = (v: unknown) => v === true || v === 'true';

function outcome(paymentId: string, t: Record<string, unknown>, raw: unknown): PaymentOutcome {
  const status = truthy(t.is_refund) || truthy(t.is_refunded) ? 'refunded' : truthy(t.pending) ? 'pending' : truthy(t.success) ? 'paid' : 'failed';
  return {
    paymentId,
    status,
    amountCents: Number(t.amount_cents) || undefined,
    providerTxnId: String(t.id ?? ''),
    providerOrderId: pick(t, 'order.id') || String(t.order ?? ''),
    raw,
  };
}

export const paymob: Gateway = {
  id: 'paymob',
  name: 'Paymob',
  fields: [
    { key: 'secretKey', label: 'Secret key', secret: true, required: true, help: 'Settings → Account info. Starts with sk_test_ or sk_live_.', placeholder: 'sk_test_…' },
    { key: 'publicKey', label: 'Public key', secret: false, required: true, help: 'Same page. Starts with egy_pk_test_ or egy_pk_live_.', placeholder: 'egy_pk_test_…' },
    { key: 'hmacSecret', label: 'HMAC secret', secret: true, required: true, help: 'Settings → Account info. Verifies payment callbacks.' },
    { key: 'integrationIds', label: 'Integration IDs', secret: false, required: true, help: 'Developers → Payment integrations. Comma-separated (card, wallet…).', placeholder: '4567890, 4567891' },
    { key: 'baseUrl', label: 'API host', secret: false, required: false, help: 'Leave empty for Egypt (https://accept.paymob.com).', placeholder: 'https://accept.paymob.com' },
  ],

  validate(cfg) {
    const v = cfg.values;
    const problems: string[] = [];
    if (v.secretKey && !/^sk_(test|live)_/.test(v.secretKey)) problems.push('The secret key should start with sk_test_ or sk_live_.');
    if (v.secretKey && !v.secretKey.startsWith(`sk_${cfg.mode}_`)) problems.push(`The secret key is not a ${cfg.mode} key.`);
    if (v.integrationIds && !v.integrationIds.split(',').every((x) => /^\s*\d+\s*$/.test(x))) problems.push('Integration IDs must be numbers separated by commas.');
    return problems;
  },

  async createCheckout(cfg, input, http) {
    const [first = 'NA', ...rest] = input.customer.name.trim().split(/\s+/).filter(Boolean);
    const res = await http(`${base(cfg)}/v1/intention/`, {
      method: 'POST',
      headers: { Authorization: `Token ${cfg.values.secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: input.amountCents,
        currency: input.currency,
        payment_methods: cfg.values.integrationIds!.split(',').map((x) => Number(x.trim())),
        items: [{ name: input.description.slice(0, 50), amount: input.amountCents, description: input.description.slice(0, 255), quantity: 1 }],
        billing_data: {
          first_name: first,
          last_name: rest.join(' ') || 'NA',
          email: input.customer.email || 'NA',
          phone_number: input.customer.phone || 'NA',
        },
        special_reference: input.paymentId,
        notification_url: input.webhookUrl,
        redirection_url: input.returnUrl,
        extras: { payment_id: input.paymentId },
      }),
    });
    const body = (res.json ?? {}) as { client_secret?: string; intention_order_id?: number | string; detail?: string };
    if (res.status >= 300 || !body.client_secret) throw new GatewayError('paymob', 'could not start the payment', body);
    const url = new URL(`${base(cfg)}/unifiedcheckout/`);
    url.searchParams.set('publicKey', cfg.values.publicKey!);
    url.searchParams.set('clientSecret', body.client_secret);
    return { redirectUrl: url.toString(), providerOrderId: body.intention_order_id ? String(body.intention_order_id) : undefined };
  },

  async handleWebhook(cfg, req) {
    const body = JSON.parse(req.rawBody || '{}') as { type?: string; obj?: Record<string, unknown> };
    if (body.type && body.type !== 'TRANSACTION') return null;
    const obj = body.obj;
    if (!obj) throw new SignatureError('paymob', 'callback has no transaction');
    if (!sameSignature(paymobCallbackHmac(obj, cfg.values.hmacSecret!), req.query.hmac)) throw new SignatureError('paymob', 'HMAC does not match');
    return outcome(pick(obj, 'order.merchant_order_id'), obj, body);
  },

  async handleReturn(cfg, query) {
    if (!sameSignature(paymobRedirectHmac(query, cfg.values.hmacSecret!), query.hmac)) return null;
    return outcome(query.merchant_order_id ?? '', query, query);
  },

  async refund(cfg, input, http) {
    const res = await http(`${base(cfg)}/api/acceptance/void_refund/refund`, {
      method: 'POST',
      headers: { Authorization: `Token ${cfg.values.secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction_id: Number(input.providerTxnId), amount_cents: input.amountCents }),
    });
    const body = (res.json ?? {}) as { success?: boolean; detail?: string };
    if (res.status >= 300 || body.success === false) throw new GatewayError('paymob', 'refund refused', body);
  },
};
