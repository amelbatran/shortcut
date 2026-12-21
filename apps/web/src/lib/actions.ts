import { ZodError } from 'zod';
import { AppError, translateError } from '@/server/errors';
import { getI18n } from './i18n';

export interface ActionState {
  error?: string;
  ok?: string;
}

/** Runs a server action body and turns known errors into a message for the form. */
export async function safely(fn: () => Promise<string | void>): Promise<ActionState> {
  const i18n = await getI18n();
  try {
    const ok = await fn();
    return { ok: i18n.t(ok || 'Saved.') };
  } catch (err) {
    if (err instanceof AppError) return { error: translateError(err, i18n) };
    if (err instanceof ZodError) {
      const i = err.issues[0];
      return { error: i ? `${i18n.t(i.path.join('.') || 'Input')}: ${i.message}` : i18n.t('Check the form and try again.') };
    }
    // Let Next.js redirects and not-found responses through.
    if (err && typeof err === 'object' && 'digest' in err) throw err;
    console.error(err);
    return { error: i18n.t('Something went wrong. Try again.') };
  }
}

export const str = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim();
export const num = (fd: FormData, key: string) => Number(fd.get(key) ?? NaN);
/** Pounds typed in a form ("35" or "35.50") → cents. */
export const cents = (fd: FormData, key: string) => Math.round(Number(String(fd.get(key) ?? '').replace(/[^0-9.]/g, '')) * 100);
