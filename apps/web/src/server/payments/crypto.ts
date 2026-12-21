import { createHmac, timingSafeEqual } from 'node:crypto';

export const hmacHex = (algo: 'sha256' | 'sha512', key: string, data: string) => createHmac(algo, key).update(data, 'utf8').digest('hex');
export const hmacBase64 = (key: string, data: string) => createHmac('sha256', key).update(data, 'utf8').digest('base64');

/** Constant-time comparison of two signatures (case-insensitive for hex). */
export function sameSignature(expected: string, received: string | undefined | null): boolean {
  if (!received) return false;
  const a = Buffer.from(expected.toLowerCase());
  const b = Buffer.from(received.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A nested value as a string ("" when missing), for building signed strings. */
export function pick(obj: unknown, path: string): string {
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return '';
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur === null || cur === undefined ? '' : String(cur);
}
