import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Gateway secrets are stored encrypted (AES-256-GCM). The key comes from
 * PAYMENTS_ENCRYPTION_KEY, or SESSION_SECRET when that is not set. Changing the
 * key makes saved secrets unreadable: enter them again in the admin.
 */
function key(): Buffer {
  const raw = process.env.PAYMENTS_ENCRYPTION_KEY || process.env.SESSION_SECRET || '';
  if (process.env.NODE_ENV === 'production' && raw.length < 32) {
    throw new Error('Set PAYMENTS_ENCRYPTION_KEY (32+ characters) to store payment gateway secrets');
  }
  return createHash('sha256').update(`shortcut-payments:${raw || 'dev-only-secret'}`).digest();
}

export function encryptSecrets(values: Record<string, string>): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(values), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}

export function decryptSecrets(blob: string): Record<string, string> {
  if (!blob) return {};
  const [v, iv, tag, data] = blob.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unreadable gateway secrets');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  const text = Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  return JSON.parse(text) as Record<string, string>;
}

/** "••••1234" for showing that a secret is saved without showing it. */
export function maskSecret(value: string | undefined): string {
  if (!value) return '';
  return `••••${value.slice(-4)}`;
}
