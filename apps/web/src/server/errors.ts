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

/** An error whose message is safe to show to the person using the app. */
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
  get status(): number {
    return STATUS[this.code];
  }
}

export const notFound = (what = 'That page') => new AppError('not_found', `${what} could not be found.`);
export const forbidden = () => new AppError('forbidden', 'You do not have access to this.');

/** Postgres error code for an exclusion-constraint violation (our double-booking guard). */
export function isOverlapError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23P01';
}
