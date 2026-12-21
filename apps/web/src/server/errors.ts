import type { I18n } from '@shortcut/core';
export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'slot_taken'
  | 'rate_limited'
  | 'policy';

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  slot_taken: 409,
  rate_limited: 429,
  policy: 422,
};

/**
 * An error whose message is safe to show to the person using the app. The
 * message is an English template ("Wait {s} seconds…"); `vars` fill it, and
 * `translateError` shows it in the reader's language.
 */
export class AppError extends Error {
  public template: string;
  constructor(
    public code: ErrorCode,
    template: string,
    public details?: unknown,
    public vars?: Record<string, string | number>,
  ) {
    super(fill(template, vars));
    this.template = template;
  }
  get status(): number {
    return STATUS[this.code];
  }
}

function fill(text: string, vars?: Record<string, string | number>) {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

/** The error in the reader's language. Word values (statuses, "This shop") are translated too. */
export function translateError(err: AppError, i18n: I18n): string {
  const vars = err.vars && Object.fromEntries(Object.entries(err.vars).map(([k, v]) => [k, typeof v === 'string' ? i18n.t(v) : v]));
  return i18n.t(err.template, vars);
}

export const notFound = (what = 'That page') => new AppError('not_found', '{what} could not be found.', undefined, { what });
export const forbidden = () => new AppError('forbidden', 'You do not have access to this.');

/** Postgres error code for an exclusion-constraint violation (our double-booking guard). */
export function isOverlapError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23P01';
}
