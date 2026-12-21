export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; status: number };

/** fetch wrapper for our JSON API from the browser. Cookies carry the session. */
export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json?.error?.message ?? `Request failed (${res.status})`, code: json?.error?.code, status: res.status };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: 'You seem to be offline. Check your connection.', status: 0 };
  }
}
