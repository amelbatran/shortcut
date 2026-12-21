import { ZodError } from 'zod';
import { AppError } from '@/server/errors';

export interface ActionState {
  error?: string;
  ok?: string;
}

/** Runs a server action body and turns known errors into a message for the form. */
export async function safely(fn: () => Promise<string | void>): Promise<ActionState> {
  try {
    const ok = await fn();
    return { ok: ok || 'Saved.' };
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    if (err instanceof ZodError) {
      const i = err.issues[0];
      return { error: i ? `${i.path.join('.') || 'Input'}: ${i.message}` : 'Check the form and try again.' };
    }
    // Let Next.js redirects and not-found responses through.
    if (err && typeof err === 'object' && 'digest' in err) throw err;
    console.error(err);
    return { error: 'Something went wrong. Try again.' };
  }
}

export const str = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim();
export const num = (fd: FormData, key: string) => Number(fd.get(key) ?? NaN);
/** Dollars typed in a form ("35" or "35.50") → cents. */
export const cents = (fd: FormData, key: string) => Math.round(Number(String(fd.get(key) ?? '').replace(/[^0-9.]/g, '')) * 100);
