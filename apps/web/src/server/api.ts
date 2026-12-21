import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import { userFromToken } from './auth';
import { createI18n, isLocale, pickLocale, type Locale } from '@shortcut/core';
import { AppError, translateError } from './errors';
import { SESSION_COOKIE } from './session';
import type { User } from './types';

export interface ApiContext<P> {
  req: Request;
  params: P;
  locale: Locale;
  user: User | null;
  /** The bearer or cookie token that authenticated this request. */
  token: string | null;
  body<T>(schema: ZodType<T>): Promise<T>;
  query<T>(schema: ZodType<T>): T;
}

function readToken(req: Request): { token: string | null; viaCookie: boolean } {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) return { token: auth.slice(7).trim(), viaCookie: false };
  const cookie = req.headers.get('cookie') ?? '';
  const match = cookie.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return { token: match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : null, viaCookie: Boolean(match) };
}

/** Cookie-authenticated writes must come from our own pages (CSRF guard). Bearer tokens (mobile) are exempt. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser clients
  try {
    return new URL(origin).host === (req.headers.get('x-forwarded-host') ?? req.headers.get('host'));
  } catch {
    return false;
  }
}

/** The request's language: the locale cookie (web) or Accept-Language (mobile). */
export function requestLocale(req: Request): Locale {
  const cookie = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith('sc_locale='))?.slice(10);
  return isLocale(cookie) ? cookie : pickLocale(req.headers.get('accept-language'));
}

export function errorResponse(err: unknown, locale: Locale = 'en'): NextResponse {
  const i18n = createI18n(locale);
  if (err instanceof AppError) {
    return NextResponse.json({ error: { code: err.code, message: translateError(err, i18n), details: err.details } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const message = first ? `${first.path.join('.') || 'input'}: ${first.message}` : i18n.t('Invalid input');
    return NextResponse.json({ error: { code: 'bad_request', message, details: err.issues } }, { status: 400 });
  }
  console.error(err);
  return NextResponse.json({ error: { code: 'internal', message: i18n.t('Something went wrong on our side. Try again.') } }, { status: 500 });
}

/** Wraps a route handler: auth, CSRF check, validation helpers and error mapping. */
export function route<P = Record<string, string>>(fn: (ctx: ApiContext<P>) => Promise<unknown>) {
  return async (req: Request, segment: { params: Promise<P> }) => {
    try {
      const { token, viaCookie } = readToken(req);
      if (viaCookie && req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) {
        throw new AppError('forbidden', 'Cross-site request refused.');
      }
      const user = await userFromToken(token);
      const url = new URL(req.url);
      const ctx: ApiContext<P> = {
        req,
        locale: requestLocale(req),
        params: await segment.params,
        user,
        token,
        async body(schema) {
          const raw = await req.json().catch(() => {
            throw new AppError('bad_request', 'Send a JSON body.');
          });
          return schema.parse(raw);
        },
        query(schema) {
          return schema.parse(Object.fromEntries(url.searchParams));
        },
      };
      const result = await fn(ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (err) {
      return errorResponse(err, requestLocale(req));
    }
  };
}
