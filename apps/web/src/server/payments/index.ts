import type { GatewayId } from '@shortcut/core';
import type { Gateway, HttpFetch } from './types';
import { paymob } from './paymob';
import { kashier } from './kashier';
import { geidea } from './geidea';

export const gateways: Record<GatewayId, Gateway> = { paymob, kashier, geidea };

const realFetch: HttpFetch = async (url, init) => {
  const res = await fetch(url, { method: init.method, headers: init.headers, body: init.body, signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { text: text.slice(0, 500) };
  }
  return { status: res.status, json };
};

let httpImpl: HttpFetch = realFetch;
/** The HTTP client gateways use. Tests swap it for a fake. */
export const http: HttpFetch = (url, init) => httpImpl(url, init);
export function setHttpForTests(fn: HttpFetch | null) {
  httpImpl = fn ?? realFetch;
}

export * from './types';
