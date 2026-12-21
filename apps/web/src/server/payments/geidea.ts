import { GatewayError, major, type Gateway, type GatewayConfig, type HttpFetch, type PaymentOutcome } from './types';
import { hmacBase64 } from './crypto';

/**
 * Geidea. Hosted payment page (HPP) via a signed session. Callbacks are not
 * trusted as they arrive: we ask Geidea for the order with our own credentials.
 */
export const GEIDEA_HOSTS = {
  eg: { api: 'https://api.merchant.geidea.net', page: 'https://www.merchant.geidea.net/hpp/checkout/' },
  sa: { api: 'https://api.ksamerchant.geidea.net', page: 'https://www.ksamerchant.geidea.net/hpp/checkout/' },
  ae: { api: 'https://api.geidea.ae', page: 'https://payments.geidea.ae/hpp/checkout/' },
} as const;
type Region = keyof typeof GEIDEA_HOSTS;

/** Geidea's timestamp: UTC, "M/D/YYYY h:mm:ss AM". */
export function geideaTimestamp(now: Date) {
  const h = now.getUTCHours();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getUTCMonth() + 1}/${now.getUTCDate()}/${now.getUTCFullYear()} ${h % 12 || 12}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())} ${h < 12 ? 'AM' : 'PM'}`;
}

export const geideaSessionSignature = (apiPassword: string, publicKey: string, amount: string, currency: string, reference: string, timestamp: string) =>
  hmacBase64(apiPassword, `${publicKey}${amount}${currency}${reference}${timestamp}`);

export const geideaRefundSignature = (apiPassword: string, publicKey: string, amount: string, orderId: string, timestamp: string) =>
  hmacBase64(apiPassword, `${timestamp}${publicKey}${amount}${orderId}`);

const COUNTRY_CODES = ['20', '966', '971', '965', '973', '974', '968', '962'];
/** "+201001234567" → { code: "+20", number: "1001234567" }. */
export function splitPhone(e164: string): { code: string; number: string } | null {
  const digits = e164.replace(/[^\d]/g, '');
  const cc = COUNTRY_CODES.find((c) => digits.startsWith(c));
  return cc ? { code: `+${cc}`, number: digits.slice(cc.length) } : null;
}

const hosts = (cfg: GatewayConfig) => GEIDEA_HOSTS[(cfg.values.region as Region) in GEIDEA_HOSTS ? (cfg.values.region as Region) : 'eg'];
const auth = (cfg: GatewayConfig) => `Basic ${Buffer.from(`${cfg.values.publicKey}:${cfg.values.apiPassword}`).toString('base64')}`;
const now = () => new Date();

/** Asks Geidea what became of the order made under our reference. */
async function lookup(cfg: GatewayConfig, paymentId: string, http: HttpFetch): Promise<PaymentOutcome> {
  const res = await http(`${hosts(cfg).api}/pgw/api/v1/direct/order?MerchantReferenceId=${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: auth(cfg) },
  });
  const body = (res.json ?? {}) as { order?: Record<string, unknown> };
  const order = body.order ?? {};
  if (res.status === 404 || (res.status < 300 && !order.orderId)) return { paymentId, status: 'pending', raw: body };
  if (res.status >= 300) throw new GatewayError('geidea', 'order lookup failed', body);
  const state = String(order.status ?? '');
  const detailed = String(order.detailedStatus ?? '');
  const status: PaymentOutcome['status'] = /refund/i.test(detailed)
    ? 'refunded'
    : state === 'Success'
      ? /authori[sz]ed$/i.test(detailed)
        ? 'pending'
        : 'paid'
      : state === 'Failed'
        ? 'failed'
        : 'pending';
  const amount = order.totalAmount ?? order.amount;
  return {
    paymentId,
    status,
    amountCents: amount === undefined ? undefined : Math.round(Number(amount) * 100),
    providerOrderId: String(order.orderId),
    providerTxnId: String(order.orderId),
    raw: order,
  };
}

export const geidea: Gateway = {
  id: 'geidea',
  name: 'Geidea',
  fields: [
    { key: 'publicKey', label: 'Merchant public key', secret: false, required: true, help: 'Merchant portal → Payment gateway → Gateway settings.' },
    { key: 'apiPassword', label: 'API password', secret: true, required: true, help: 'Same page. Signs requests and looks up orders.' },
    { key: 'region', label: 'Region', secret: false, required: false, help: 'eg (Egypt, default), sa (Saudi Arabia) or ae (UAE).', placeholder: 'eg' },
  ],

  validate(cfg) {
    const r = cfg.values.region;
    return r && !(r in GEIDEA_HOSTS) ? ['Region must be eg, sa or ae.'] : [];
  },

  async createCheckout(cfg, input, http) {
    const amount = major(input.amountCents);
    const timestamp = geideaTimestamp(now());
    const { publicKey, apiPassword } = cfg.values;
    const [first, ...rest] = input.customer.name.trim().split(/\s+/).filter(Boolean);
    const phone = splitPhone(input.customer.phone);
    const res = await http(`${hosts(cfg).api}/payment-intent/api/v2/direct/session`, {
      method: 'POST',
      headers: { Authorization: auth(cfg), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Number(amount),
        currency: input.currency,
        timestamp,
        merchantReferenceId: input.paymentId,
        signature: geideaSessionSignature(apiPassword!, publicKey!, amount, input.currency, input.paymentId, timestamp),
        paymentOperation: 'Pay',
        language: input.locale,
        callbackUrl: input.webhookUrl,
        returnUrl: input.returnUrl,
        customer: {
          ...(input.customer.email ? { email: input.customer.email } : {}),
          ...(phone ? { phoneNumber: phone.number, phoneCountryCode: phone.code } : {}),
          ...(first ? { firstName: first } : {}),
          ...(rest.length ? { lastName: rest.join(' ') } : {}),
        },
        order: { description: input.description.slice(0, 200) },
        appearance: { uiMode: 'redirection' },
      }),
    });
    const body = (res.json ?? {}) as { responseCode?: string; session?: { id?: string } };
    const sessionId = body.session?.id;
    if (res.status >= 300 || body.responseCode !== '000' || !sessionId) throw new GatewayError('geidea', 'could not start the payment', body);
    return { redirectUrl: `${hosts(cfg).page}?${sessionId}` };
  },

  async handleWebhook(cfg, req, http) {
    const body = JSON.parse(req.rawBody || '{}') as { order?: { merchantReferenceId?: string } };
    const ref = body.order?.merchantReferenceId;
    if (!ref) return null;
    return lookup(cfg, ref, http);
  },

  async handleReturn(cfg, query, http) {
    const ref = query.pid || query.merchantReferenceId;
    return ref ? lookup(cfg, ref, http) : null;
  },

  async refund(cfg, input, http) {
    const amount = major(input.amountCents);
    const timestamp = geideaTimestamp(now());
    const { publicKey, apiPassword } = cfg.values;
    const res = await http(`${hosts(cfg).api}/pgw/api/v2/direct/refund`, {
      method: 'POST',
      headers: { Authorization: auth(cfg), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: input.providerOrderId,
        refundAmount: Number(amount),
        timestamp,
        signature: geideaRefundSignature(apiPassword!, publicKey!, amount, input.providerOrderId, timestamp),
      }),
    });
    const body = (res.json ?? {}) as { responseCode?: string };
    if (res.status >= 300 || body.responseCode !== '000') throw new GatewayError('geidea', 'refund refused', body);
  },
};
