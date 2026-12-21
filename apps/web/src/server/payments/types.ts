import type { GatewayId } from '@shortcut/core';

export type GatewayMode = 'test' | 'live';

/** A setting the admin fills in for a gateway. Secret fields are encrypted and never shown again. */
export interface CredentialField {
  key: string;
  label: string;
  secret: boolean;
  required: boolean;
  help: string;
  placeholder?: string;
}

/** A gateway's saved settings: plain config plus decrypted secrets. */
export interface GatewayConfig {
  mode: GatewayMode;
  values: Record<string, string>;
}

export interface CheckoutInput {
  /** Our payment id. Sent to the gateway as the merchant order reference. */
  paymentId: string;
  amountCents: number;
  currency: string;
  description: string;
  customer: { name: string; phone: string; email?: string | null };
  /** Where the gateway sends the payer back. */
  returnUrl: string;
  /** Where the gateway posts the result, server to server. */
  webhookUrl: string;
  locale: 'ar' | 'en';
}

export interface CheckoutResult {
  redirectUrl: string;
  /** The gateway's own id for this checkout, if it gives one up front. */
  providerOrderId?: string;
}

/** A verified result from the gateway about one of our payments. */
export interface PaymentOutcome {
  paymentId: string;
  status: 'paid' | 'failed' | 'pending' | 'refunded';
  amountCents?: number;
  providerTxnId?: string;
  providerOrderId?: string;
  /** Payload to keep in the audit log. */
  raw: unknown;
}

export interface IncomingRequest {
  rawBody: string;
  headers: Record<string, string>;
  query: Record<string, string>;
}

export interface RefundInput {
  amountCents: number;
  currency: string;
  providerTxnId: string;
  providerOrderId: string;
  paymentId: string;
}

/** HTTP access, injected so tests run without the network. */
export type HttpFetch = (url: string, init: { method: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; json: unknown }>;

export interface Gateway {
  id: GatewayId;
  name: string;
  fields: CredentialField[];
  /** Checks the settings are complete; returns the problems in plain words. */
  validate(cfg: GatewayConfig): string[];
  createCheckout(cfg: GatewayConfig, input: CheckoutInput, http: HttpFetch): Promise<CheckoutResult>;
  /**
   * Verifies a server-to-server callback and reads the outcome. Returns null if
   * it is not about a payment (e.g. a card-token event). Throws if the signature is wrong.
   */
  handleWebhook(cfg: GatewayConfig, req: IncomingRequest, http: HttpFetch): Promise<PaymentOutcome | null>;
  /**
   * Reads the payer's return to our site. Returns an outcome only when the
   * gateway signs the return (or we confirm it with the gateway); otherwise
   * null and the webhook decides.
   */
  handleReturn(cfg: GatewayConfig, query: Record<string, string>, http: HttpFetch): Promise<PaymentOutcome | null>;
  refund(cfg: GatewayConfig, input: RefundInput, http: HttpFetch): Promise<void>;
}

export class GatewayError extends Error {
  constructor(
    public gateway: GatewayId,
    message: string,
    public detail?: unknown,
  ) {
    super(`${gateway}: ${message}`);
  }
}

export class SignatureError extends GatewayError {}

/** Amount in major units with two decimals, as Kashier and Geidea expect ("150.00"). */
export const major = (cents: number) => (cents / 100).toFixed(2);
